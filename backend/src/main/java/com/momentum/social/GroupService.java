package com.momentum.social;

import com.momentum.billing.BillingService;
import com.momentum.billing.Entitlements;
import com.momentum.common.Db;
import com.momentum.common.Ids;
import com.momentum.common.error.ApiException;
import com.momentum.notification.service.NotificationService;
import com.momentum.social.GroupDtos.ChallengeRequest;
import com.momentum.social.GroupDtos.GroupRequest;
import com.momentum.social.GroupDtos.PostRequest;
import com.momentum.social.GroupDtos.SharingRequest;
import com.momentum.user.service.SettingsService;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Map;

/**
 * Small private accountability groups (invite code only, no public discovery). Members share ONLY the numbers they
 * switched on (weekly focus minutes, habit days, learning minutes) - never journals, notes, distractions or goals'
 * details. There are no rankings: challenges show the group's combined progress toward a shared target.
 */
@Service
public class GroupService {

    private static final String CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final JdbcTemplate jdbc;
    private final SettingsService settings;
    private final BillingService billing;
    private final NotificationService notifications;
    private final Clock clock;

    public GroupService(JdbcTemplate jdbc, SettingsService settings, BillingService billing, NotificationService notifications, Clock clock) {
        this.jdbc = jdbc;
        this.settings = settings;
        this.billing = billing;
        this.notifications = notifications;
        this.clock = clock;
    }

    private void requireMember(String userId, String groupId) {
        if (groupId == null || Db.count(jdbc, "SELECT count(*) FROM group_members WHERE group_id = ? AND user_id = ?", groupId, userId) == 0) {
            throw ApiException.notFound("Group");
        }
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> mine(String userId) {
        return Db.list(jdbc, """
                SELECT g.id, g.name, g.description, m.role, (SELECT count(*) FROM group_members x WHERE x.group_id = g.id) AS members,
                       g.max_members AS "maxMembers", g.created_at AS "createdAt"
                FROM accountability_groups g JOIN group_members m ON m.group_id = g.id AND m.user_id = ? ORDER BY g.created_at""", userId);
    }

    @Transactional
    public Map<String, Object> create(String userId, GroupRequest r) {
        long owned = Db.count(jdbc, "SELECT count(*) FROM accountability_groups WHERE owner_id = ?", userId);
        if (owned >= 1 && !billing.has(userId, Entitlements.Feature.GROUPS_PLUS)) {
            throw ApiException.forbidden("The free plan lets you create one group (you can join as many as you like).");
        }
        String id = Ids.newId();
        Instant now = clock.instant();
        for (int attempt = 0; ; attempt++) {
            try {
                Db.update(jdbc, "INSERT INTO accountability_groups (id, name, description, owner_id, invite_code, max_members, created_at) VALUES (?,?,?,?,?,?,?)",
                        id, r.name().trim(), Db.blankToNull(r.description()), userId, inviteCode(), r.maxMembers(), now);
                break;
            } catch (DuplicateKeyException e) {
                if (attempt > 5) {
                    throw e;
                }
            }
        }
        Db.update(jdbc, "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?,?,'OWNER',?)", id, userId, now);
        return get(userId, id);
    }

    static String inviteCode() {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < 8; i++) {
            b.append(CODE_CHARS.charAt(RANDOM.nextInt(CODE_CHARS.length())));
        }
        return b.toString();
    }

    @Transactional
    public Map<String, Object> join(String userId, String code) {
        Map<String, Object> g = Db.one(jdbc, "SELECT id, max_members AS max FROM accountability_groups WHERE invite_code = ?", code.trim().toUpperCase())
                .orElseThrow(() -> ApiException.notFound("Group with this invite code"));
        String id = (String) g.get("id");
        if (Db.count(jdbc, "SELECT count(*) FROM group_members WHERE group_id = ? AND user_id = ?", id, userId) > 0) {
            return get(userId, id);
        }
        if (Db.count(jdbc, "SELECT count(*) FROM group_members WHERE group_id = ?", id) >= Db.intVal(g.get("max"))) {
            throw ApiException.conflict("This group is full.");
        }
        Db.update(jdbc, "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?,?,'MEMBER',?)", id, userId, clock.instant());
        return get(userId, id);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> get(String userId, String groupId) {
        requireMember(userId, groupId);
        LocalDate today = settings.today(userId);
        LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        Map<String, Object> g = Db.one(jdbc, """
                SELECT g.id, g.name, g.description, g.max_members AS "maxMembers", g.created_at AS "createdAt",
                       CASE WHEN g.owner_id = ? THEN g.invite_code END AS "inviteCode", (g.owner_id = ?) AS "isOwner"
                FROM accountability_groups g WHERE g.id = ?""", userId, userId, groupId).orElseThrow();
        // Shared numbers are computed only for members who opted in; others show null ("not shared").
        g.put("members", Db.list(jdbc, """
                SELECT p.display_name AS "displayName", p.avatar, m.role, m.joined_at AS "joinedAt", (m.user_id = ?) AS "isMe",
                       m.share_focus AS "shareFocus", m.share_habits AS "shareHabits", m.share_learning AS "shareLearning",
                       CASE WHEN m.share_focus THEN (SELECT coalesce(sum(f.focused_seconds),0) / 60 FROM focus_sessions f WHERE f.user_id = m.user_id
                           AND f.local_date >= ? AND f.status IN ('COMPLETED','ABANDONED')) END AS "focusMinutesThisWeek",
                       CASE WHEN m.share_habits THEN (SELECT count(DISTINCT l.log_date) FROM habit_logs l WHERE l.user_id = m.user_id
                           AND l.log_date >= ? AND l.status IN ('DONE','PARTIAL')) END AS "habitDaysThisWeek",
                       CASE WHEN m.share_learning THEN (SELECT coalesce(sum(s.minutes),0) FROM learning_sessions s WHERE s.user_id = m.user_id
                           AND s.local_date >= ?) END AS "learningMinutesThisWeek"
                FROM group_members m JOIN user_profiles p ON p.user_id = m.user_id WHERE m.group_id = ? ORDER BY m.joined_at""",
                userId, monday, monday, monday, groupId));
        g.put("posts", Db.list(jdbc, """
                SELECT gp.id, gp.kind, gp.body, gp.created_at AS "createdAt", p.display_name AS "author", (gp.user_id = ?) AS "mine"
                FROM group_posts gp JOIN user_profiles p ON p.user_id = gp.user_id WHERE gp.group_id = ? ORDER BY gp.created_at DESC LIMIT 50""",
                userId, groupId));
        List<Map<String, Object>> challenges = Db.list(jdbc, """
                SELECT c.id, c.title, c.metric, c.target, c.start_date AS "startDate", c.end_date AS "endDate",
                       (SELECT count(*) FROM challenge_participants cp WHERE cp.challenge_id = c.id) AS participants,
                       EXISTS (SELECT 1 FROM challenge_participants cp WHERE cp.challenge_id = c.id AND cp.user_id = ?) AS joined
                FROM challenges c WHERE c.group_id = ? ORDER BY c.end_date DESC LIMIT 20""", userId, groupId);
        for (Map<String, Object> c : challenges) {
            c.put("groupProgress", challengeProgress((String) c.get("id"), (String) c.get("metric"), (LocalDate) c.get("startDate"), (LocalDate) c.get("endDate"), null));
            c.put("myProgress", Boolean.TRUE.equals(c.get("joined"))
                    ? challengeProgress((String) c.get("id"), (String) c.get("metric"), (LocalDate) c.get("startDate"), (LocalDate) c.get("endDate"), userId) : null);
        }
        g.put("challenges", challenges);
        g.put("privacy", "Only the numbers each member switched on are visible. Journals, notes, distractions and goal details are never shared.");
        return g;
    }

    /** Combined progress of the participants (or one participant) - consented by joining the challenge. */
    long challengeProgress(String challengeId, String metric, LocalDate from, LocalDate to, String onlyUser) {
        String users = onlyUser == null ? "SELECT user_id FROM challenge_participants WHERE challenge_id = ?" : "SELECT ?::varchar";
        Object key = onlyUser == null ? challengeId : onlyUser;
        return switch (metric) {
            case "FOCUS_MINUTES" -> Db.count(jdbc, "SELECT coalesce(sum(focused_seconds),0) / 60 FROM focus_sessions WHERE user_id IN (" + users
                    + ") AND local_date BETWEEN ? AND ? AND status IN ('COMPLETED','ABANDONED')", key, from, to);
            case "HABIT_DAYS" -> Db.count(jdbc, "SELECT count(*) FROM (SELECT DISTINCT user_id, log_date FROM habit_logs WHERE user_id IN (" + users
                    + ") AND log_date BETWEEN ? AND ? AND status IN ('DONE','PARTIAL')) x", key, from, to);
            default -> Db.count(jdbc, "SELECT coalesce(sum(minutes),0) FROM learning_sessions WHERE user_id IN (" + users
                    + ") AND local_date BETWEEN ? AND ?", key, from, to);
        };
    }

    @Transactional
    public Map<String, Object> sharing(String userId, String groupId, SharingRequest r) {
        requireMember(userId, groupId);
        Db.update(jdbc, "UPDATE group_members SET share_focus = ?, share_habits = ?, share_learning = ? WHERE group_id = ? AND user_id = ?",
                r.shareFocus(), r.shareHabits(), r.shareLearning(), groupId, userId);
        return get(userId, groupId);
    }

    @Transactional
    public Map<String, Object> post(String userId, String groupId, PostRequest r) {
        requireMember(userId, groupId);
        Db.update(jdbc, "INSERT INTO group_posts (id, group_id, user_id, kind, body, created_at) VALUES (?,?,?,?,?,?)",
                Ids.newId(), groupId, userId, r.kind(), r.body().trim(), clock.instant());
        return get(userId, groupId);
    }

    @Transactional
    public Map<String, Object> deletePost(String userId, String postId) {
        Map<String, Object> p = Db.one(jdbc, "SELECT group_id AS g, user_id AS u FROM group_posts WHERE id = ?", postId)
                .orElseThrow(() -> ApiException.notFound("Post"));
        String groupId = (String) p.get("g");
        requireMember(userId, groupId);
        boolean owner = Db.count(jdbc, "SELECT count(*) FROM accountability_groups WHERE id = ? AND owner_id = ?", groupId, userId) > 0;
        if (!userId.equals(p.get("u")) && !owner) {
            throw ApiException.forbidden();
        }
        Db.update(jdbc, "DELETE FROM group_posts WHERE id = ?", postId);
        return get(userId, groupId);
    }

    @Transactional
    public Map<String, Object> addChallenge(String userId, String groupId, ChallengeRequest r) {
        requireMember(userId, groupId);
        if (r.endDate().isBefore(r.startDate()) || r.endDate().isAfter(r.startDate().plusDays(92))) {
            throw ApiException.validation("endDate", "a challenge lasts between 1 and 92 days");
        }
        String id = Ids.newId();
        Db.update(jdbc, "INSERT INTO challenges (id, group_id, created_by, title, metric, target, start_date, end_date, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
                id, groupId, userId, r.title().trim(), r.metric(), r.target(), r.startDate(), r.endDate(), clock.instant());
        Db.update(jdbc, "INSERT INTO challenge_participants (challenge_id, user_id, joined_at) VALUES (?,?,?)", id, userId, clock.instant());
        return get(userId, groupId);
    }

    @Transactional
    public Map<String, Object> joinChallenge(String userId, String challengeId, boolean join) {
        String groupId = Db.one(jdbc, "SELECT group_id AS g FROM challenges WHERE id = ?", challengeId).map(r -> (String) r.get("g"))
                .orElseThrow(() -> ApiException.notFound("Challenge"));
        requireMember(userId, groupId);
        if (join) {
            Db.update(jdbc, "INSERT INTO challenge_participants (challenge_id, user_id, joined_at) VALUES (?,?,?) ON CONFLICT DO NOTHING",
                    challengeId, userId, clock.instant());
        } else {
            Db.update(jdbc, "DELETE FROM challenge_participants WHERE challenge_id = ? AND user_id = ?", challengeId, userId);
        }
        return get(userId, groupId);
    }

    @Transactional
    public void leave(String userId, String groupId) {
        requireMember(userId, groupId);
        if (Db.count(jdbc, "SELECT count(*) FROM accountability_groups WHERE id = ? AND owner_id = ?", groupId, userId) > 0) {
            Db.update(jdbc, "DELETE FROM accountability_groups WHERE id = ?", groupId); // owner leaving closes the group
            return;
        }
        Db.update(jdbc, "DELETE FROM challenge_participants WHERE user_id = ? AND challenge_id IN (SELECT id FROM challenges WHERE group_id = ?)", userId, groupId);
        Db.update(jdbc, "DELETE FROM group_members WHERE group_id = ? AND user_id = ?", groupId, userId);
    }

    /** Owner removes a member (e.g. someone who misused the invite code). */
    @Transactional
    public Map<String, Object> regenerateCode(String userId, String groupId) {
        if (Db.count(jdbc, "SELECT count(*) FROM accountability_groups WHERE id = ? AND owner_id = ?", groupId, userId) == 0) {
            throw ApiException.notFound("Group");
        }
        Db.update(jdbc, "UPDATE accountability_groups SET invite_code = ? WHERE id = ?", inviteCode(), groupId);
        return get(userId, groupId);
    }

    /** Sends a small encouragement notification (rate-limited by the dedupe key: once per sender/receiver/day). */
    @Transactional
    public void encourage(String userId, String groupId, String displayName) {
        requireMember(userId, groupId);
        String me = Db.one(jdbc, "SELECT display_name AS n FROM user_profiles WHERE user_id = ?", userId).map(r -> (String) r.get("n")).orElse("A member");
        for (Map<String, Object> m : Db.list(jdbc, """
                SELECT m.user_id AS u FROM group_members m JOIN user_profiles p ON p.user_id = m.user_id
                WHERE m.group_id = ? AND p.display_name = ? AND m.user_id <> ?""", groupId, displayName, userId)) {
            notifications.remind(new NotificationService.Draft((String) m.get("u"), "GROUP", me + " is cheering you on",
                    "Keep going - small steps count.", "/groups/" + groupId,
                    "cheer:" + userId + ":" + m.get("u") + ":" + settings.today(userId)), false);
        }
    }
}
