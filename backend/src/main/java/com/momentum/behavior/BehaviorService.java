package com.momentum.behavior;

import com.momentum.behavior.BehaviorDtos.EventRequest;
import com.momentum.behavior.BehaviorDtos.PlanRequest;
import com.momentum.behavior.BehaviorDtos.ReplacementRequest;
import com.momentum.behavior.BehaviorDtos.TriggerRequest;
import com.momentum.common.Db;
import com.momentum.common.Ids;
import com.momentum.common.TimeMath;
import com.momentum.common.error.ApiException;
import com.momentum.growth.XpService;
import com.momentum.user.service.SettingsService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Behaviour-change coach for habits the user wants to reduce. Workflow: identify the behaviour, record triggers,
 * understand the reward and the underlying need, make the better alternative easier and the unwanted behaviour
 * harder, practise a replacement, review and adjust. Slips are recorded without judgement.
 *
 * <p>This is a self-help tool. It never diagnoses or claims to treat addiction; when the user describes severe
 * distress or loss of control it suggests professional support.
 */
@Service
public class BehaviorService {

    public static final String SUPPORT_MESSAGE = "It sounds like this is taking a real toll. A self-help tool can support you, "
            + "but talking to a doctor, counsellor or a support service you trust can make a big difference. Reaching out is a strength.";

    private static final List<String> DISTRESS_SIGNALS = List.of("can't stop", "cannot stop", "out of control", "ruining my life",
            "ruined my life", "hopeless", "can't function", "cannot function", "lost my job", "hate myself", "addicted", "addiction",
            "self harm", "self-harm", "suicid", "no way out");

    public static final List<Map<String, Object>> STEPS = List.of(
            step(1, "Name the behaviour", "Describe it plainly, without judging yourself."),
            step(2, "Notice the triggers", "When, where, with whom, after what, on which device?"),
            step(3, "Understand the reward", "What does it give you in the moment?"),
            step(4, "Find the underlying need", "Boredom, stress, tiredness, loneliness, avoiding a task?"),
            step(5, "Make the better option easier", "Reduce friction for what you'd rather do."),
            step(6, "Make the behaviour harder", "Add friction: log out, move the app, put the phone in another room."),
            step(7, "Practise a replacement", "A small action that meets the same need."),
            step(8, "Review what happened", "Look at urges, slips and what helped."),
            step(9, "Adjust the plan", "Keep what works, change what doesn't."));

    private static Map<String, Object> step(int n, String title, String hint) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("step", n);
        m.put("title", title);
        m.put("hint", hint);
        return m;
    }

    private final JdbcTemplate jdbc;
    private final SettingsService settings;
    private final XpService xp;
    private final Clock clock;

    public BehaviorService(JdbcTemplate jdbc, SettingsService settings, XpService xp, Clock clock) {
        this.jdbc = jdbc;
        this.settings = settings;
        this.xp = xp;
        this.clock = clock;
    }

    /** Detects phrases that suggest severe distress or loss of control (never a diagnosis). */
    public static boolean distressSignal(String... texts) {
        for (String t : texts) {
            if (t == null) {
                continue;
            }
            String l = t.toLowerCase(Locale.ROOT).replace('’', '\'');
            if (DISTRESS_SIGNALS.stream().anyMatch(l::contains)) {
                return true;
            }
        }
        return false;
    }

    private static final String COLUMNS = """
            p.id, p.habit_id AS "habitId", h.title AS "habitTitle", p.behavior, p.when_it_happens AS "whenItHappens",
            p.reward_obtained AS "rewardObtained", p.underlying_need AS "underlyingNeed", p.hide_cue AS "hideCue", p.reframe, p.friction_up AS "frictionUp",
            p.friction_down AS "frictionDown", p.consequence, p.target, p.daily_limit_minutes AS "dailyLimitMinutes",
            p.baseline_minutes AS "baselineMinutes", p.severity, p.support_suggested AS "supportSuggested", p.step, p.status,
            p.review_note AS "reviewNote", p.created_at AS "createdAt", p.updated_at AS "updatedAt\"""";

    @Transactional(readOnly = true)
    public List<Map<String, Object>> list(String userId) {
        LocalDate today = settings.today(userId);
        List<Map<String, Object>> plans = Db.list(jdbc, "SELECT " + COLUMNS + """
                 FROM behavior_plans p LEFT JOIN habits h ON h.id = p.habit_id WHERE p.user_id = ? AND p.status <> 'ARCHIVED'
                ORDER BY p.created_at DESC""", userId);
        for (Map<String, Object> p : plans) {
            p.putAll(Db.one(jdbc, """
                    SELECT count(*) FILTER (WHERE resisted) AS "urgesResisted7d", count(*) FILTER (WHERE NOT resisted) AS "slips7d",
                           coalesce(sum(minutes) FILTER (WHERE NOT resisted), 0) AS "minutes7d"
                    FROM behavior_events WHERE plan_id = ? AND local_date > ?""", p.get("id"), today.minusDays(7)).orElseThrow());
        }
        return plans;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> get(String userId, String id) {
        Map<String, Object> p = Db.one(jdbc, "SELECT " + COLUMNS + " FROM behavior_plans p LEFT JOIN habits h ON h.id = p.habit_id "
                + "WHERE p.id = ? AND p.user_id = ?", id, userId).orElseThrow(() -> ApiException.notFound("Plan"));
        p.put("steps", STEPS);
        p.put("triggers", Db.list(jdbc, """
                SELECT t.id, t.kind, t.description, (SELECT count(*) FROM behavior_events e WHERE e.trigger_id = t.id) AS uses
                FROM behavior_triggers t WHERE t.plan_id = ? ORDER BY t.created_at""", id));
        p.put("replacements", Db.list(jdbc, """
                SELECT id, description, tried_count AS "triedCount", helped_count AS "helpedCount" FROM replacement_behaviors
                WHERE plan_id = ? ORDER BY helped_count DESC, created_at""", id));
        p.put("actions", Db.list(jdbc, """
                SELECT id, description, done_at AS "doneAt" FROM behavior_actions WHERE plan_id = ? ORDER BY created_at""", id));
        p.put("events", Db.list(jdbc, """
                SELECT e.id, e.resisted, e.minutes, e.feeling, e.note, e.occurred_at AS "occurredAt", e.local_date AS "localDate",
                       t.description AS "trigger", r.description AS "replacement"
                FROM behavior_events e LEFT JOIN behavior_triggers t ON t.id = e.trigger_id
                LEFT JOIN replacement_behaviors r ON r.id = e.replacement_id
                WHERE e.plan_id = ? ORDER BY e.occurred_at DESC LIMIT 50""", id));
        p.put("insights", insights(userId, id));
        p.put("supportMessage", Boolean.TRUE.equals(p.get("supportSuggested")) ? SUPPORT_MESSAGE : null);
        return p;
    }

    /** Observations only from what the user recorded - no guesses. */
    @Transactional(readOnly = true)
    public Map<String, Object> insights(String userId, String planId) {
        LocalDate today = settings.today(userId);
        Map<String, Object> out = new LinkedHashMap<>(Db.one(jdbc, """
                SELECT count(*) AS events, count(*) FILTER (WHERE resisted) AS resisted, count(*) FILTER (WHERE NOT resisted) AS slips,
                       coalesce(round(avg(minutes) FILTER (WHERE NOT resisted)), 0) AS "avgSlipMinutes"
                FROM behavior_events WHERE plan_id = ? AND local_date > ?""", planId, today.minusDays(30)).orElseThrow());
        long events = Db.longVal(out.get("events"));
        out.put("resistRate", events == 0 ? null : Math.round(Db.longVal(out.get("resisted")) * 100.0 / events));
        out.put("byHour", Db.list(jdbc, """
                SELECT local_minute / 60 AS hour, count(*) AS count FROM behavior_events WHERE plan_id = ? AND local_date > ?
                GROUP BY 1 ORDER BY 2 DESC LIMIT 5""", planId, today.minusDays(30)));
        out.put("byFeeling", Db.list(jdbc, """
                SELECT feeling, count(*) AS count FROM behavior_events WHERE plan_id = ? AND feeling IS NOT NULL AND local_date > ?
                GROUP BY 1 ORDER BY 2 DESC""", planId, today.minusDays(30)));
        out.put("dailyMinutes", Db.list(jdbc, """
                SELECT d::date AS date, coalesce(sum(e.minutes) FILTER (WHERE NOT e.resisted), 0) AS minutes,
                       count(e.id) FILTER (WHERE e.resisted) AS resisted
                FROM generate_series(?::date, ?::date, interval '1 day') d
                LEFT JOIN behavior_events e ON e.local_date = d::date AND e.plan_id = ? GROUP BY d ORDER BY d""",
                today.minusDays(13), today, planId));
        out.put("bestReplacement", Db.one(jdbc, """
                SELECT description, helped_count AS "helpedCount", tried_count AS "triedCount" FROM replacement_behaviors
                WHERE plan_id = ? AND helped_count > 0 ORDER BY helped_count * 1.0 / tried_count DESC, helped_count DESC LIMIT 1""", planId)
                .orElse(null));
        return out;
    }

    @Transactional
    public Map<String, Object> create(String userId, PlanRequest r) {
        Db.requireOwnedOrNull(jdbc, "habits", r.habitId(), userId, "Habit");
        String id = Ids.newId();
        Instant now = clock.instant();
        boolean support = r.severity() >= 3 || distressSignal(r.behavior(), r.whenItHappens(), r.rewardObtained(), r.reviewNote());
        Db.update(jdbc, """
                INSERT INTO behavior_plans (id, user_id, habit_id, behavior, when_it_happens, reward_obtained, underlying_need, hide_cue, reframe,
                    friction_up, friction_down, consequence, target, daily_limit_minutes, baseline_minutes, severity, support_suggested, step,
                    status, review_note, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'ACTIVE',?,?,?)""",
                id, userId, r.habitId(), r.behavior().trim(), Db.blankToNull(r.whenItHappens()), Db.blankToNull(r.rewardObtained()),
                r.underlyingNeed(), Db.blankToNull(r.hideCue()), Db.blankToNull(r.reframe()), Db.blankToNull(r.frictionUp()),
                Db.blankToNull(r.frictionDown()), Db.blankToNull(r.consequence()), Db.blankToNull(r.target()),
                r.dailyLimitMinutes(), r.baselineMinutes(), r.severity(), support, r.step(), Db.blankToNull(r.reviewNote()), now, now);
        return get(userId, id);
    }

    @Transactional
    public Map<String, Object> update(String userId, String id, PlanRequest r) {
        Db.requireOwned(jdbc, "behavior_plans", id, userId, "Plan");
        Db.requireOwnedOrNull(jdbc, "habits", r.habitId(), userId, "Habit");
        boolean support = r.severity() >= 3 || distressSignal(r.behavior(), r.whenItHappens(), r.rewardObtained(), r.reviewNote());
        Db.update(jdbc, """
                UPDATE behavior_plans SET habit_id=?, behavior=?, when_it_happens=?, reward_obtained=?, underlying_need=?, hide_cue=?, reframe=?,
                    friction_up=?, friction_down=?, consequence=?, target=?, daily_limit_minutes=?, baseline_minutes=?, severity=?,
                    support_suggested = support_suggested OR ?, step=?, review_note=?, updated_at=? WHERE id=? AND user_id=?""",
                r.habitId(), r.behavior().trim(), Db.blankToNull(r.whenItHappens()), Db.blankToNull(r.rewardObtained()), r.underlyingNeed(),
                Db.blankToNull(r.hideCue()), Db.blankToNull(r.reframe()), Db.blankToNull(r.frictionUp()), Db.blankToNull(r.frictionDown()),
                Db.blankToNull(r.consequence()), Db.blankToNull(r.target()), r.dailyLimitMinutes(),
                r.baselineMinutes(), r.severity(), support, r.step(), Db.blankToNull(r.reviewNote()), clock.instant(), id, userId);
        return get(userId, id);
    }

    @Transactional
    public Map<String, Object> setStatus(String userId, String id, String status) {
        Db.requireOwned(jdbc, "behavior_plans", id, userId, "Plan");
        Db.update(jdbc, "UPDATE behavior_plans SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?", status, clock.instant(), id, userId);
        return get(userId, id);
    }

    @Transactional
    public Map<String, Object> addTrigger(String userId, String planId, TriggerRequest r) {
        Db.requireOwned(jdbc, "behavior_plans", planId, userId, "Plan");
        Db.update(jdbc, "INSERT INTO behavior_triggers (id, plan_id, user_id, kind, description, created_at) VALUES (?,?,?,?,?,?)",
                Ids.newId(), planId, userId, r.kind(), r.description().trim(), clock.instant());
        return get(userId, planId);
    }

    @Transactional
    public Map<String, Object> deleteTrigger(String userId, String triggerId) {
        Db.requireOwned(jdbc, "behavior_triggers", triggerId, userId, "Trigger");
        String planId = jdbc.queryForObject("SELECT plan_id FROM behavior_triggers WHERE id = ?", String.class, triggerId);
        Db.update(jdbc, "DELETE FROM behavior_triggers WHERE id = ? AND user_id = ?", triggerId, userId);
        return get(userId, planId);
    }

    /** One-time actions (commitment devices): a single good decision now that removes many future temptations. */
    @Transactional
    public Map<String, Object> addAction(String userId, String planId, String description) {
        Db.requireOwned(jdbc, "behavior_plans", planId, userId, "Plan");
        Db.update(jdbc, "INSERT INTO behavior_actions (id, plan_id, user_id, description, created_at) VALUES (?,?,?,?,?)",
                Ids.newId(), planId, userId, description.trim(), clock.instant());
        return get(userId, planId);
    }

    @Transactional
    public Map<String, Object> setActionDone(String userId, String actionId, boolean done) {
        Db.requireOwned(jdbc, "behavior_actions", actionId, userId, "Action");
        Db.update(jdbc, "UPDATE behavior_actions SET done_at = ? WHERE id = ? AND user_id = ?", done ? clock.instant() : null, actionId, userId);
        return get(userId, jdbc.queryForObject("SELECT plan_id FROM behavior_actions WHERE id = ?", String.class, actionId));
    }

    @Transactional
    public Map<String, Object> deleteAction(String userId, String actionId) {
        Db.requireOwned(jdbc, "behavior_actions", actionId, userId, "Action");
        String planId = jdbc.queryForObject("SELECT plan_id FROM behavior_actions WHERE id = ?", String.class, actionId);
        Db.update(jdbc, "DELETE FROM behavior_actions WHERE id = ? AND user_id = ?", actionId, userId);
        return get(userId, planId);
    }

    @Transactional
    public Map<String, Object> addReplacement(String userId, String planId, ReplacementRequest r) {
        Db.requireOwned(jdbc, "behavior_plans", planId, userId, "Plan");
        Db.update(jdbc, "INSERT INTO replacement_behaviors (id, plan_id, user_id, description, created_at) VALUES (?,?,?,?,?)",
                Ids.newId(), planId, userId, r.description().trim(), clock.instant());
        return get(userId, planId);
    }

    @Transactional
    public Map<String, Object> deleteReplacement(String userId, String replacementId) {
        Db.requireOwned(jdbc, "replacement_behaviors", replacementId, userId, "Replacement");
        String planId = jdbc.queryForObject("SELECT plan_id FROM replacement_behaviors WHERE id = ?", String.class, replacementId);
        Db.update(jdbc, "DELETE FROM replacement_behaviors WHERE id = ? AND user_id = ?", replacementId, userId);
        return get(userId, planId);
    }

    /** Records an urge or a slip. Slips on a linked REDUCE habit are mirrored into its log for that day. */
    @Transactional
    public Map<String, Object> recordEvent(String userId, String planId, EventRequest r) {
        Db.requireOwned(jdbc, "behavior_plans", planId, userId, "Plan");
        if (r.triggerId() != null && Db.count(jdbc, "SELECT count(*) FROM behavior_triggers WHERE id = ? AND plan_id = ?", r.triggerId(), planId) == 0) {
            throw ApiException.notFound("Trigger");
        }
        if (r.replacementId() != null) {
            if (Db.count(jdbc, "SELECT count(*) FROM replacement_behaviors WHERE id = ? AND plan_id = ?", r.replacementId(), planId) == 0) {
                throw ApiException.notFound("Replacement");
            }
            Db.update(jdbc, "UPDATE replacement_behaviors SET tried_count = tried_count + 1, helped_count = helped_count + ? WHERE id = ?",
                    Boolean.TRUE.equals(r.helped()) ? 1 : 0, r.replacementId());
        }
        Instant now = clock.instant();
        ZoneId zone = settings.zone(userId);
        LocalDate day = TimeMath.localDate(now, zone);
        String id = Ids.newId();
        Db.update(jdbc, """
                INSERT INTO behavior_events (id, plan_id, user_id, trigger_id, replacement_id, resisted, minutes, feeling, note, occurred_at,
                    local_date, local_minute) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
                id, planId, userId, r.triggerId(), r.replacementId(), r.resisted(), r.resisted() ? 0 : r.minutes(), r.feeling(),
                Db.blankToNull(r.note()), now, day, TimeMath.minuteOfDay(now, zone));
        String habitId = jdbc.queryForObject("SELECT habit_id FROM behavior_plans WHERE id = ?", String.class, planId);
        if (!r.resisted() && habitId != null) {
            Db.update(jdbc, """
                    INSERT INTO habit_logs (id, habit_id, user_id, log_date, status, minutes, created_at, updated_at) VALUES (?,?,?,?,'SLIP',?,?,?)
                    ON CONFLICT (habit_id, log_date) DO UPDATE SET status = 'SLIP',
                        minutes = coalesce(habit_logs.minutes, 0) + EXCLUDED.minutes, updated_at = EXCLUDED.updated_at""",
                    Ids.newId(), habitId, userId, day, r.minutes(), now, now);
        }
        if (r.resisted()) {
            xp.award(userId, XpService.Kind.URGE, id, 5, day);
        }
        if (distressSignal(r.note())) {
            Db.update(jdbc, "UPDATE behavior_plans SET support_suggested = TRUE WHERE id = ?", planId);
        }
        Map<String, Object> out = get(userId, planId);
        out.put("message", r.resisted() ? "You noticed the urge and let it pass. That is exactly the skill you are building."
                : "Recorded - no judgement. Each slip shows you more about your triggers. What could make the next one easier to resist?");
        return out;
    }
}
