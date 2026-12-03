package com.momentum.habit;

import com.momentum.common.Db;
import com.momentum.common.Ids;
import com.momentum.common.TimeMath;
import com.momentum.common.error.ApiException;
import com.momentum.growth.XpService;
import com.momentum.habit.HabitDtos.HabitRequest;
import com.momentum.habit.HabitDtos.LogRequest;
import com.momentum.user.service.SettingsService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Habit transformation: positive habits to build and unwanted habits to reduce, with cue / habit stacking,
 * minimum (two-minute) version, environment design, reward and a recovery plan. Missed days are recorded without
 * judgement and never wipe out the history.
 */
@Service
public class HabitService {

    private final JdbcTemplate jdbc;
    private final SettingsService settings;
    private final XpService xp;
    private final Clock clock;

    public HabitService(JdbcTemplate jdbc, SettingsService settings, XpService xp, Clock clock) {
        this.jdbc = jdbc;
        this.settings = settings;
        this.xp = xp;
        this.clock = clock;
    }

    private static final String COLUMNS = """
            h.id, h.kind, h.title, h.identity_statement AS "identityStatement", h.cue, h.location, h.pair_with AS "pairWith", h.obstacle, h.stack_after_habit_id AS "stackAfterHabitId",
            s.title AS "stackAfterTitle", h.current_behavior AS "currentBehavior", h.desired_behavior AS "desiredBehavior",
            h.motivation, h.environment, h.minimum_action AS "minimumAction", h.full_action AS "fullAction", h.reward,
            h.recovery_plan AS "recoveryPlan", h.difficulty, h.schedule, h.days_mask AS "daysMask", h.times_per_week AS "timesPerWeek",
            h.target_minutes AS "targetMinutes", h.preferred_minute AS "preferredMinute", h.reminder_enabled AS "reminderEnabled",
            h.goal_id AS "goalId", g.title AS "goalTitle", h.category_id AS "categoryId", h.status, h.start_date AS "startDate",
            h.created_at AS "createdAt",
            (SELECT p.id FROM behavior_plans p WHERE p.habit_id = h.id AND p.status <> 'ARCHIVED' LIMIT 1) AS "behaviorPlanId\"""";
    private static final String FROM = " FROM habits h LEFT JOIN habits s ON s.id = h.stack_after_habit_id LEFT JOIN goals g ON g.id = h.goal_id ";

    static HabitMath.Schedule schedule(Map<String, Object> h) {
        Number times = (Number) h.get("timesPerWeek");
        return new HabitMath.Schedule((String) h.get("schedule"), Db.intVal(h.get("daysMask")),
                times == null ? null : times.intValue(), (LocalDate) h.get("startDate"));
    }

    private Map<String, Map<LocalDate, String>> logsByHabit(String userId, LocalDate from) {
        Map<String, Map<LocalDate, String>> out = new HashMap<>();
        Db.list(jdbc, "SELECT habit_id AS h, log_date AS d, status FROM habit_logs WHERE user_id = ? AND log_date >= ?", userId, from)
                .forEach(r -> out.computeIfAbsent((String) r.get("h"), k -> new HashMap<>()).put((LocalDate) r.get("d"), (String) r.get("status")));
        return out;
    }

    private Map<String, List<LocalDate>> rescheduledTo(String userId, LocalDate from) {
        Map<String, List<LocalDate>> out = new HashMap<>();
        Db.list(jdbc, "SELECT habit_id AS h, rescheduled_to AS d FROM habit_logs WHERE user_id = ? AND rescheduled_to >= ?", userId, from)
                .forEach(r -> out.computeIfAbsent((String) r.get("h"), k -> new ArrayList<>()).add((LocalDate) r.get("d")));
        return out;
    }

    /** Active and paused habits with today's state and 30-day stats, stacked habits ordered after their anchor. */
    @Transactional(readOnly = true)
    public Map<String, Object> list(String userId, boolean includeArchived) {
        LocalDate today = settings.today(userId);
        List<Map<String, Object>> habits = Db.list(jdbc, "SELECT " + COLUMNS + FROM + "WHERE h.user_id = ?"
                + (includeArchived ? "" : " AND h.status <> 'ARCHIVED'") + " ORDER BY h.preferred_minute NULLS LAST, h.created_at", userId);
        Map<String, Map<LocalDate, String>> logs = logsByHabit(userId, today.minusDays(400));
        Map<String, List<LocalDate>> moved = rescheduledTo(userId, today.minusDays(7));
        Map<String, Object> notes = new HashMap<>();
        Db.list(jdbc, "SELECT habit_id AS h, note, minutes FROM habit_logs WHERE user_id = ? AND log_date = ?", userId, today)
                .forEach(r -> notes.put((String) r.get("h"), r));
        int dueToday = 0;
        int doneToday = 0;
        for (Map<String, Object> h : habits) {
            String id = (String) h.get("id");
            Map<LocalDate, String> l = logs.getOrDefault(id, Map.of());
            HabitMath.Schedule s = schedule(h);
            boolean due = "ACTIVE".equals(h.get("status")) && HabitMath.dueOn(s, today, l, moved.getOrDefault(id, List.of()));
            h.put("dueToday", due);
            h.put("todayStatus", l.get(today));
            h.put("yesterdayStatus", l.get(today.minusDays(1)));
            h.put("missedYesterday", HabitMath.scheduledOn(s, today.minusDays(1)) && (l.get(today.minusDays(1)) == null
                    || List.of("MISSED", "SLIP").contains(l.get(today.minusDays(1)))) && today.minusDays(1).isAfter(s.startDate().minusDays(1)));
            h.put("stats", HabitMath.stats(s, l, today, 30));
            h.put("last7", last7(l, today));
            if (due) {
                dueToday++;
                if (HabitMath.value(l.get(today)) > 0) {
                    doneToday++;
                }
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("date", today);
        out.put("habits", stackOrder(habits));
        out.put("dueToday", dueToday);
        out.put("doneToday", doneToday);
        long tracked = habits.stream().filter(x -> "ACTIVE".equals(x.get("status"))).count();
        out.put("activeCount", tracked);
        out.put("capHint", tracked > 5 ? "You are tracking " + tracked + " active habits. Focusing on a few at a time usually works better - "
                + "consider pausing one until the others feel automatic." : null);
        return out;
    }

    private static List<Map<String, Object>> last7(Map<LocalDate, String> l, LocalDate today) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (int i = 6; i >= 0; i--) {
            LocalDate d = today.minusDays(i);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("date", d);
            m.put("status", l.get(d));
            out.add(m);
        }
        return out;
    }

    /** Habits that are stacked after another one are placed right after their anchor. */
    static List<Map<String, Object>> stackOrder(List<Map<String, Object>> habits) {
        Map<String, List<Map<String, Object>>> after = new HashMap<>();
        List<Map<String, Object>> roots = new ArrayList<>();
        Map<String, Map<String, Object>> byId = new HashMap<>();
        habits.forEach(h -> byId.put((String) h.get("id"), h));
        for (Map<String, Object> h : habits) {
            Object anchor = h.get("stackAfterHabitId");
            if (anchor != null && byId.containsKey(anchor)) {
                after.computeIfAbsent((String) anchor, k -> new ArrayList<>()).add(h);
            } else {
                roots.add(h);
            }
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : roots) {
            append(r, after, out, 0);
        }
        return out;
    }

    private static void append(Map<String, Object> h, Map<String, List<Map<String, Object>>> after, List<Map<String, Object>> out, int depth) {
        if (depth > 10 || out.contains(h)) {
            return;
        }
        out.add(h);
        for (Map<String, Object> c : after.getOrDefault((String) h.get("id"), List.of())) {
            append(c, after, out, depth + 1);
        }
    }

    @Transactional(readOnly = true)
    public Map<String, Object> get(String userId, String id) {
        Map<String, Object> h = Db.one(jdbc, "SELECT " + COLUMNS + FROM + "WHERE h.id = ? AND h.user_id = ?", id, userId)
                .orElseThrow(() -> ApiException.notFound("Habit"));
        LocalDate today = settings.today(userId);
        Map<LocalDate, String> l = logsByHabit(userId, ((LocalDate) h.get("startDate")).minusDays(1)).getOrDefault(id, Map.of());
        HabitMath.Schedule s = schedule(h);
        h.put("stats30", HabitMath.stats(s, l, today, 30));
        h.put("stats90", HabitMath.stats(s, l, today, 90));
        h.put("logs", Db.list(jdbc, """
                SELECT log_date AS date, status, minutes, rescheduled_to AS "rescheduledTo", note, logged_minute AS "loggedMinute"
                FROM habit_logs WHERE habit_id = ? AND user_id = ? AND log_date >= ? ORDER BY log_date DESC""", id, userId, today.minusDays(120)));
        h.put("weekly", Db.list(jdbc, """
                SELECT date_trunc('week', log_date)::date AS week, count(*) FILTER (WHERE status = 'DONE') AS done,
                       count(*) FILTER (WHERE status = 'PARTIAL') AS partial, count(*) FILTER (WHERE status IN ('MISSED','SLIP')) AS missed
                FROM habit_logs WHERE habit_id = ? AND log_date >= ? GROUP BY 1 ORDER BY 1""", id, today.minusDays(84)));
        h.put("bestMinute", Db.one(jdbc, """
                SELECT round(avg(logged_minute))::int AS m FROM habit_logs WHERE habit_id = ? AND status = 'DONE' AND logged_minute IS NOT NULL""", id)
                .map(r -> r.get("m")).orElse(null));
        h.put("missNotes", Db.list(jdbc, """
                SELECT log_date AS date, status, note FROM habit_logs WHERE habit_id = ? AND status IN ('MISSED','SLIP','PARTIAL')
                  AND note IS NOT NULL ORDER BY log_date DESC LIMIT 10""", id));
        h.put("stackedAfter", Db.list(jdbc, "SELECT id, title FROM habits WHERE stack_after_habit_id = ? AND status <> 'ARCHIVED'", id));
        int reps = (int) Db.count(jdbc, "SELECT count(*) FROM habit_logs WHERE habit_id = ? AND status IN ('DONE','PARTIAL')", id);
        h.put("repetitions", reps);
        h.put("strengthModel", strength(reps));
        h.put("automaticityChecks", Db.list(jdbc, """
                SELECT score, repetitions, checked_at AS "checkedAt" FROM habit_automaticity_checks WHERE habit_id = ? ORDER BY checked_at""", id));
        List<Map<String, Object>> reasons = Db.list(jdbc, """
                SELECT miss_reason AS reason, count(*) AS count FROM habit_logs WHERE habit_id = ? AND miss_reason IS NOT NULL AND log_date > ?
                GROUP BY miss_reason ORDER BY count(*) DESC""", id, today.minusDays(30));
        h.put("missReasons", reasons);
        h.put("troubleshoot", reasons.isEmpty() ? null : troubleshoot((String) reasons.get(0).get("reason"), (String) h.get("minimumAction"),
                (String) h.get("motivation")));
        return h;
    }

    /**
     * A transparent MODEL (not a measurement) of how automatic a habit may have become: habit strength rises with
     * repetitions and levels off. 1 - e^(-reps/22) reaches ~95 % at 66 repetitions, the median plateau Lally et al.
     * (2010) observed (range 18-254). The user's own automaticity check is shown next to it.
     */
    public static int strength(int repetitions) {
        return (int) Math.round(100 * (1 - Math.exp(-repetitions / 22.0)));
    }

    /** Fogg's B = MAP troubleshooter: fix the prompt or the ability before blaming motivation. */
    public static String troubleshoot(String reason, String minimumAction, String motivation) {
        return switch (reason) {
            case "NO_PROMPT" -> "The cue seems to be missing. Anchor it right after something you already do every day, put a visible "
                    + "reminder where it happens, or switch on a reminder at your preferred time.";
            case "TOO_HARD" -> "It may be too big for now. Make the small version the goal"
                    + (minimumAction == null ? " - define a two-minute version." : ": " + minimumAction + ".");
            case "LOW_MOTIVATION" -> "Reconnect it with why it matters" + (motivation == null ? "" : " (\"" + motivation + "\")")
                    + ", or pair it with something you enjoy so it feels better in the moment.";
            case "NO_TIME" -> "Time keeps running out. Move it to a calmer part of the day or attach it to a fixed routine, and accept "
                    + "the small version on busy days.";
            case "UNWELL" -> "Rest when you are unwell - it is not a failure. Restart with the small version when you feel better.";
            default -> "Look at the notes on missed days for a pattern, then change one thing: the cue, the size, or the time.";
        };
    }

    /** Self-report automaticity check (4 items, 1-7). */
    @Transactional
    public Map<String, Object> checkAutomaticity(String userId, String habitId, List<Integer> answers) {
        Db.requireOwned(jdbc, "habits", habitId, userId, "Habit");
        double score = answers.stream().mapToInt(Integer::intValue).average().orElse(1);
        int reps = (int) Db.count(jdbc, "SELECT count(*) FROM habit_logs WHERE habit_id = ? AND status IN ('DONE','PARTIAL')", habitId);
        Db.update(jdbc, """
                INSERT INTO habit_automaticity_checks (id, habit_id, user_id, answers, score, repetitions, checked_at) VALUES (?,?,?,?,?,?,?)""",
                Ids.newId(), habitId, userId, answers.stream().map(String::valueOf).reduce((a, b) -> a + "," + b).orElse(""),
                java.math.BigDecimal.valueOf(score).setScale(2, java.math.RoundingMode.HALF_UP), reps, clock.instant());
        Map<String, Object> out = get(userId, habitId);
        out.put("message", score >= 5.5 ? "It sounds largely automatic now. You could keep it as it is, or step it up a little."
                : score >= 3.5 ? "It is becoming a habit - keep repeating it in the same context."
                : "Still effortful, which is normal early on. Repetition in the same context is what changes that.");
        return out;
    }

    @Transactional
    public Map<String, Object> create(String userId, HabitRequest r) {
        validate(userId, null, r);
        String id = Ids.newId();
        Instant now = clock.instant();
        Db.update(jdbc, """
                INSERT INTO habits (id, user_id, kind, title, identity_statement, cue, location, pair_with, obstacle, stack_after_habit_id, current_behavior,
                    desired_behavior, motivation, environment, minimum_action, full_action, reward, recovery_plan, difficulty, schedule,
                    days_mask, times_per_week, target_minutes, preferred_minute, reminder_enabled, goal_id, category_id, status,
                    start_date, created_at, updated_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'ACTIVE',?,?,?)""",
                id, userId, r.kind(), r.title().trim(), Db.blankToNull(r.identityStatement()), Db.blankToNull(r.cue()), Db.blankToNull(r.location()),
                Db.blankToNull(r.pairWith()), Db.blankToNull(r.obstacle()), r.stackAfterHabitId(),
                Db.blankToNull(r.currentBehavior()), Db.blankToNull(r.desiredBehavior()), Db.blankToNull(r.motivation()),
                Db.blankToNull(r.environment()), Db.blankToNull(r.minimumAction()), Db.blankToNull(r.fullAction()), Db.blankToNull(r.reward()),
                Db.blankToNull(r.recoveryPlan()), r.difficulty(), r.schedule(), mask(r), times(r), r.targetMinutes(), r.preferredMinute(),
                r.reminderEnabled(), r.goalId(), r.categoryId(), r.startDate() == null ? settings.today(userId) : r.startDate(), now, now);
        return get(userId, id);
    }

    @Transactional
    public Map<String, Object> update(String userId, String id, HabitRequest r) {
        Db.requireOwned(jdbc, "habits", id, userId, "Habit");
        validate(userId, id, r);
        Db.update(jdbc, """
                UPDATE habits SET kind=?, title=?, identity_statement=?, cue=?, location=?, pair_with=?, obstacle=?, stack_after_habit_id=?, current_behavior=?, desired_behavior=?,
                    motivation=?, environment=?, minimum_action=?, full_action=?, reward=?, recovery_plan=?, difficulty=?, schedule=?, days_mask=?,
                    times_per_week=?, target_minutes=?, preferred_minute=?, reminder_enabled=?, goal_id=?, category_id=?,
                    start_date=coalesce(?, start_date), updated_at=? WHERE id=? AND user_id=?""",
                r.kind(), r.title().trim(), Db.blankToNull(r.identityStatement()), Db.blankToNull(r.cue()), Db.blankToNull(r.location()),
                Db.blankToNull(r.pairWith()), Db.blankToNull(r.obstacle()), r.stackAfterHabitId(),
                Db.blankToNull(r.currentBehavior()), Db.blankToNull(r.desiredBehavior()), Db.blankToNull(r.motivation()),
                Db.blankToNull(r.environment()), Db.blankToNull(r.minimumAction()), Db.blankToNull(r.fullAction()), Db.blankToNull(r.reward()),
                Db.blankToNull(r.recoveryPlan()), r.difficulty(), r.schedule(), mask(r), times(r), r.targetMinutes(), r.preferredMinute(),
                r.reminderEnabled(), r.goalId(), r.categoryId(), r.startDate(), clock.instant(), id, userId);
        return get(userId, id);
    }

    private static int mask(HabitRequest r) {
        return "SPECIFIC_DAYS".equals(r.schedule()) ? r.daysMask() : 127;
    }

    private static Integer times(HabitRequest r) {
        return "WEEKLY_TIMES".equals(r.schedule()) ? r.timesPerWeek() : null;
    }

    private void validate(String userId, String id, HabitRequest r) {
        if ("WEEKLY_TIMES".equals(r.schedule()) && r.timesPerWeek() == null) {
            throw ApiException.validation("timesPerWeek", "is required for an n-times-per-week habit");
        }
        if (r.stackAfterHabitId() != null) {
            if (r.stackAfterHabitId().equals(id)) {
                throw ApiException.validation("stackAfterHabitId", "a habit cannot be stacked after itself");
            }
            Db.requireOwned(jdbc, "habits", r.stackAfterHabitId(), userId, "Anchor habit");
        }
        Db.requireOwnedOrNull(jdbc, "goals", r.goalId(), userId, "Goal");
        if (r.categoryId() != null && Db.count(jdbc, "SELECT count(*) FROM activity_categories WHERE id = ? AND (user_id IS NULL OR user_id = ?)",
                r.categoryId(), userId) == 0) {
            throw ApiException.notFound("Category");
        }
    }

    @Transactional
    public Map<String, Object> setStatus(String userId, String id, String status) {
        Db.requireOwned(jdbc, "habits", id, userId, "Habit");
        Db.update(jdbc, "UPDATE habits SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?", status, clock.instant(), id, userId);
        return get(userId, id);
    }

    /** Upserts the log for one day. Future days can't be logged (except as the target of a reschedule). */
    @Transactional
    public Map<String, Object> log(String userId, String habitId, LogRequest r) {
        Map<String, Object> h = Db.one(jdbc, "SELECT kind, start_date AS s FROM habits WHERE id = ? AND user_id = ?", habitId, userId)
                .orElseThrow(() -> ApiException.notFound("Habit"));
        LocalDate today = settings.today(userId);
        if (r.date().isAfter(today)) {
            throw ApiException.validation("date", "can't log a future day");
        }
        boolean reduce = "REDUCE".equals(h.get("kind"));
        if (!reduce && "SLIP".equals(r.status())) {
            throw ApiException.validation("status", "SLIP is for habits you are reducing");
        }
        if ("RESCHEDULED".equals(r.status()) && (r.rescheduledTo() == null || !r.rescheduledTo().isAfter(r.date())
                || r.rescheduledTo().isAfter(r.date().plusDays(7)))) {
            throw ApiException.validation("rescheduledTo", "pick a day within the next week");
        }
        if (r.date().isBefore((LocalDate) h.get("s"))) {
            Db.update(jdbc, "UPDATE habits SET start_date = ? WHERE id = ?", r.date(), habitId);
        }
        Instant now = clock.instant();
        Integer minute = r.date().equals(today) ? TimeMath.minuteOfDay(now, settings.zone(userId)) : null;
        Db.update(jdbc, """
                INSERT INTO habit_logs (id, habit_id, user_id, log_date, status, minutes, rescheduled_to, note, miss_reason, logged_minute, created_at, updated_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
                ON CONFLICT (habit_id, log_date) DO UPDATE SET status = EXCLUDED.status, minutes = EXCLUDED.minutes,
                    rescheduled_to = EXCLUDED.rescheduled_to, note = EXCLUDED.note, miss_reason = EXCLUDED.miss_reason,
                    logged_minute = coalesce(EXCLUDED.logged_minute, habit_logs.logged_minute), updated_at = EXCLUDED.updated_at""",
                Ids.newId(), habitId, userId, r.date(), r.status(), r.minutes(), "RESCHEDULED".equals(r.status()) ? r.rescheduledTo() : null,
                Db.blankToNull(r.note()), List.of("MISSED", "SLIP").contains(r.status()) ? r.missReason() : null, minute, now, now);
        if ("DONE".equals(r.status()) || "PARTIAL".equals(r.status())) {
            xp.award(userId, XpService.Kind.HABIT, habitId + ":" + r.date(), "DONE".equals(r.status()) ? 5 : 3, r.date());
        }
        Map<String, Object> out = get(userId, habitId);
        out.put("message", message(r.status(), reduce, (String) out.get("recoveryPlan")));
        return out;
    }

    /** Supportive feedback - never guilt. */
    static String message(String status, boolean reduce, String recoveryPlan) {
        return switch (status) {
            case "DONE" -> reduce ? "You stayed within your plan today. That counts." : "Done. Every repetition makes it more automatic.";
            case "PARTIAL" -> "The small version counts - showing up keeps the habit alive.";
            case "SKIPPED" -> "Planned rest is part of a sustainable routine.";
            case "RESCHEDULED" -> "Moved. It will show up on the new day.";
            case "MISSED", "SLIP" -> "One day doesn't erase your progress. The goal is simply to get back on track next time"
                    + (recoveryPlan == null ? "." : ": " + recoveryPlan);
            default -> null;
        };
    }

    @Transactional
    public Map<String, Object> deleteLog(String userId, String habitId, LocalDate date) {
        Db.requireOwned(jdbc, "habits", habitId, userId, "Habit");
        Db.update(jdbc, "DELETE FROM habit_logs WHERE habit_id = ? AND user_id = ? AND log_date = ?", habitId, userId, date);
        return get(userId, habitId);
    }

    /** Cross-habit analytics: best performing, hardest, completion trend, common notes on missed days. */
    @Transactional(readOnly = true)
    public Map<String, Object> analytics(String userId, int days) {
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> habits = (List<Map<String, Object>>) list(userId, false).get("habits");
        LocalDate today = settings.today(userId);
        Map<String, Map<LocalDate, String>> logs = logsByHabit(userId, today.minusDays(400));
        List<Map<String, Object>> rows = new ArrayList<>();
        for (Map<String, Object> h : habits) {
            HabitMath.Stats s = HabitMath.stats(schedule(h), logs.getOrDefault((String) h.get("id"), Map.of()), today, days);
            Map<String, Object> r = new LinkedHashMap<>();
            r.put("id", h.get("id"));
            r.put("title", h.get("title"));
            r.put("kind", h.get("kind"));
            r.put("difficulty", h.get("difficulty"));
            r.put("consistency", s.consistency());
            r.put("recoveryRate", s.recoveryRate());
            r.put("scheduled", s.scheduled());
            r.put("bestRun", s.bestRun());
            rows.add(r);
        }
        List<Map<String, Object>> withData = rows.stream().filter(r -> Db.intVal(r.get("scheduled")) > 0).toList();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("days", days);
        out.put("habits", rows);
        out.put("best", withData.stream().sorted(Comparator.comparingInt((Map<String, Object> r) -> -Db.intVal(r.get("consistency")))).limit(3).toList());
        out.put("hardest", withData.stream().sorted(Comparator.comparingInt((Map<String, Object> r) -> Db.intVal(r.get("consistency")))).limit(3).toList());
        out.put("trend", Db.list(jdbc, """
                SELECT d::date AS date, count(l.id) FILTER (WHERE l.status = 'DONE') AS done,
                       count(l.id) FILTER (WHERE l.status = 'PARTIAL') AS partial,
                       count(l.id) FILTER (WHERE l.status IN ('MISSED','SLIP')) AS missed
                FROM generate_series(?::date, ?::date, interval '1 day') d
                LEFT JOIN habit_logs l ON l.log_date = d::date AND l.user_id = ? GROUP BY d ORDER BY d""", today.minusDays(days - 1L), today, userId));
        out.put("missNotes", Db.list(jdbc, """
                SELECT h.title, l.log_date AS date, l.status, l.note FROM habit_logs l JOIN habits h ON h.id = l.habit_id
                WHERE l.user_id = ? AND l.status IN ('MISSED','SLIP') AND l.note IS NOT NULL AND l.log_date >= ?
                ORDER BY l.log_date DESC LIMIT 15""", userId, today.minusDays(days - 1L)));
        out.put("note", "Consistency = share of scheduled days kept (the small version counts as half). Recovery = how often a "
                + "missed day was followed by getting back on track. Streaks are shown, but they are not the measure of success.");
        return out;
    }
}
