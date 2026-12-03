package com.momentum.growth;

import com.momentum.common.Db;
import com.momentum.common.Ids;
import com.momentum.notification.service.NotificationService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/**
 * Ethical gamification: XP only for real, completed actions, granted at most once per (kind, ref) so repeating or
 * toggling an action never farms points. XP is never removed. Achievements are checked after every award.
 */
@Service
public class XpService {

    public enum Kind {
        FOCUS, HABIT, TASK, MILESTONE, GOAL, LEARNING, PROJECT, ASSESSMENT, DAILY_REVIEW, WEEKLY_REVIEW, TIME_AUDIT, URGE
    }

    private final JdbcTemplate jdbc;
    private final NotificationService notifications;
    private final Clock clock;

    public XpService(JdbcTemplate jdbc, NotificationService notifications, Clock clock) {
        this.jdbc = jdbc;
        this.notifications = notifications;
        this.clock = clock;
    }

    /** XP for a completed focus session: 5 + 1 per 5 minutes, at most 30 (longer is not "more virtuous"). */
    public static int focusXp(long focusedSeconds) {
        return (int) Math.min(30, 5 + focusedSeconds / 300);
    }

    /** Level from total XP: level n needs 50 * n * (n - 1) XP (0, 100, 300, 600, 1000 ...). */
    public static int level(long xp) {
        int n = 1;
        while (50L * (n + 1) * n <= xp) {
            n++;
        }
        return n;
    }

    public static long xpForLevel(int level) {
        return 50L * level * (level - 1);
    }

    @Transactional
    public void award(String userId, Kind kind, String refId, int xp, LocalDate localDate) {
        int inserted = Db.update(jdbc, """
                INSERT INTO xp_events (id, user_id, kind, ref_id, xp, local_date, created_at) VALUES (?,?,?,?,?,?,?)
                ON CONFLICT (user_id, kind, ref_id) DO NOTHING""",
                Ids.newId(), userId, kind.name(), refId, Math.max(1, Math.min(200, xp)), localDate, clock.instant());
        if (inserted > 0) {
            checkAchievements(userId);
        }
    }

    /** Evaluates every achievement rule against real records; returns codes newly earned. */
    @Transactional
    public List<String> checkAchievements(String userId) {
        List<String> earned = new ArrayList<>();
        long focusSeconds = Db.count(jdbc, "SELECT coalesce(sum(focused_seconds),0) FROM focus_sessions WHERE user_id = ? AND status = 'COMPLETED'", userId);
        grantIf(userId, "FIRST_FOCUS", Db.count(jdbc, "SELECT count(*) FROM focus_sessions WHERE user_id = ? AND status = 'COMPLETED'", userId) > 0, earned);
        grantIf(userId, "FOCUS_10H", focusSeconds >= 10 * 3600, earned);
        grantIf(userId, "FOCUS_50H", focusSeconds >= 50 * 3600, earned);
        grantIf(userId, "DEEP_90", Db.count(jdbc, "SELECT count(*) FROM focus_sessions WHERE user_id = ? AND status = 'COMPLETED' AND focused_seconds >= 5400", userId) > 0, earned);
        grantIf(userId, "FIRST_HABIT", Db.count(jdbc, "SELECT count(*) FROM habit_logs WHERE user_id = ? AND status IN ('DONE','PARTIAL')", userId) > 0, earned);
        grantIf(userId, "HABIT_30", Db.count(jdbc, """
                SELECT count(*) FROM (SELECT habit_id FROM habit_logs WHERE user_id = ? AND status = 'DONE' GROUP BY habit_id HAVING count(*) >= 30) x""", userId) > 0, earned);
        grantIf(userId, "COMEBACK", Db.count(jdbc, """
                SELECT count(*) FROM habit_logs a JOIN habit_logs b ON b.habit_id = a.habit_id AND b.log_date = a.log_date + 1
                WHERE a.user_id = ? AND a.status = 'MISSED' AND b.status IN ('DONE','PARTIAL')""", userId) > 0, earned);
        grantIf(userId, "FIRST_GOAL", Db.count(jdbc, "SELECT count(*) FROM goals WHERE user_id = ?", userId) > 0, earned);
        grantIf(userId, "MILESTONE", Db.count(jdbc, "SELECT count(*) FROM goal_milestones WHERE user_id = ? AND done_at IS NOT NULL", userId) > 0, earned);
        grantIf(userId, "GOAL_DONE", Db.count(jdbc, "SELECT count(*) FROM goals WHERE user_id = ? AND status = 'COMPLETED'", userId) > 0, earned);
        grantIf(userId, "FIRST_PROJECT", Db.count(jdbc, """
                SELECT count(*) FROM learning_items WHERE user_id = ? AND kind = 'PROJECT' AND status = 'DONE' AND evidence IS NOT NULL""", userId) > 0, earned);
        grantIf(userId, "ASSESSED", Db.count(jdbc, "SELECT count(*) FROM assessments WHERE user_id = ?", userId) > 0, earned);
        grantIf(userId, "TIME_AUDIT", Db.count(jdbc, "SELECT count(*) FROM time_audits WHERE user_id = ?", userId) > 0, earned);
        grantIf(userId, "WEEKLY_REVIEW", Db.count(jdbc, "SELECT count(*) FROM weekly_reviews WHERE user_id = ?", userId) > 0, earned);
        grantIf(userId, "URGE_SURFER", Db.count(jdbc, "SELECT count(*) FROM behavior_events WHERE user_id = ? AND resisted", userId) >= 5, earned);
        for (String code : earned) {
            String title = jdbc.queryForObject("SELECT title FROM achievements WHERE code = ?", String.class, code);
            notifications.remind(new NotificationService.Draft(userId, "ACHIEVEMENT", "Achievement: " + title,
                    "A real step forward - well done.", "/growth", "achievement:" + userId + ":" + code), false);
        }
        return earned;
    }

    private void grantIf(String userId, String code, boolean condition, List<String> earned) {
        if (condition && Db.update(jdbc, "INSERT INTO user_achievements (user_id, code, earned_at) VALUES (?,?,?) ON CONFLICT DO NOTHING",
                userId, code, clock.instant()) > 0) {
            earned.add(code);
        }
    }
}
