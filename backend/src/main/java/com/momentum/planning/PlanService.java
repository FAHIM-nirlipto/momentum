package com.momentum.planning;

import com.momentum.common.Db;
import com.momentum.common.Ids;
import com.momentum.common.TimeMath;
import com.momentum.common.error.ApiException;
import com.momentum.planning.PlanningDtos.BlockRequest;
import com.momentum.planning.PlanningDtos.BlockStatusRequest;
import com.momentum.planning.PlanningDtos.PlanRequest;
import com.momentum.user.domain.UserSettings;
import com.momentum.user.service.SettingsService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Daily planning (one most-important outcome, up to three priorities, planned focus time, rest) and hourly time
 * blocks. Plans are checked for realism - the app warns instead of letting users build impossible days.
 */
@Service
public class PlanService {

    /** Beyond this much deep work per day the planner warns that the day is probably not sustainable. */
    static final int MAX_SUSTAINABLE_FOCUS = 360;

    private final JdbcTemplate jdbc;
    private final SettingsService settings;
    private final TaskService tasks;
    private final Clock clock;

    public PlanService(JdbcTemplate jdbc, SettingsService settings, TaskService tasks, Clock clock) {
        this.jdbc = jdbc;
        this.settings = settings;
        this.tasks = tasks;
        this.clock = clock;
    }

    private static final String BLOCK_COLUMNS = """
            b.id, b.block_date AS "date", b.start_minute AS "startMinute", b.end_minute AS "endMinute", b.kind, b.label,
            b.task_id AS "taskId", t.title AS "taskTitle", b.status, b.review_note AS "reviewNote\"""";

    @Transactional(readOnly = true)
    public Map<String, Object> day(String userId, LocalDate date) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("date", date);
        Optional<Map<String, Object>> plan = planRow(userId, date);
        out.put("plan", plan.orElse(null));
        List<Map<String, Object>> priorities = new ArrayList<>();
        plan.ifPresent(p -> {
            for (String k : List.of("priority1TaskId", "priority2TaskId", "priority3TaskId")) {
                if (p.get(k) != null) {
                    priorities.add(tasks.get(userId, (String) p.get(k)));
                }
            }
        });
        out.put("priorities", priorities);
        List<Map<String, Object>> blocks = blocks(userId, date);
        out.put("blocks", blocks);
        out.put("scheduledTasks", Db.list(jdbc, "SELECT " + TaskService.COLUMNS + TaskService.FROM
                + "WHERE t.user_id = ? AND t.scheduled_date = ? ORDER BY t.priority, t.created_at", userId, date));
        out.put("focusDoneMinutes", Db.count(jdbc, """
                SELECT coalesce(sum(focused_seconds),0) / 60 FROM focus_sessions WHERE user_id = ? AND local_date = ?
                  AND status IN ('COMPLETED','ABANDONED')""", userId, date));
        out.put("yesterdayImprove", Db.one(jdbc, """
                SELECT improve FROM journal_entries WHERE user_id = ? AND kind = 'DAILY_REVIEW' AND entry_date = ?""", userId, date.minusDays(1))
                .map(r -> r.get("improve")).orElse(null));
        out.put("warnings", warnings(settings.entity(userId), plan.map(p -> Db.intVal(p.get("plannedFocusMinutes"))).orElse(0), blocks));
        out.put("estimate", estimateMultiplier(userId));
        return out;
    }

    /**
     * Planning fallacy (Buehler, Griffin & Ross 1994): people underestimate how long tasks take. From finished tasks
     * that had an estimate and recorded focus time, the median ratio actual / estimate becomes a personal multiplier
     * (needs at least 3 samples; clamped to 0.5 .. 3).
     */
    Map<String, Object> estimateMultiplier(String userId) {
        List<Double> ratios = new ArrayList<>();
        Db.list(jdbc, """
                SELECT t.estimate_minutes AS e, (SELECT sum(f.focused_seconds) / 60.0 FROM focus_sessions f WHERE f.task_id = t.id
                    AND f.status IN ('COMPLETED','ABANDONED')) AS a
                FROM tasks t WHERE t.user_id = ? AND t.status = 'DONE' AND t.estimate_minutes IS NOT NULL
                ORDER BY t.completed_at DESC LIMIT 30""", userId).forEach(r -> {
            if (r.get("a") != null && ((Number) r.get("a")).doubleValue() >= 5) {
                ratios.add(((Number) r.get("a")).doubleValue() / Db.intVal(r.get("e")));
            }
        });
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("samples", ratios.size());
        out.put("multiplier", multiplier(ratios));
        return out;
    }

    static Double multiplier(List<Double> ratios) {
        if (ratios.size() < 3) {
            return null;
        }
        List<Double> sorted = ratios.stream().sorted().toList();
        int n = sorted.size();
        double median = n % 2 == 1 ? sorted.get(n / 2) : (sorted.get(n / 2 - 1) + sorted.get(n / 2)) / 2;
        return Math.round(Math.max(0.5, Math.min(3.0, median)) * 10) / 10.0;
    }

    private Optional<Map<String, Object>> planRow(String userId, LocalDate date) {
        return Db.one(jdbc, """
                SELECT id, plan_date AS "date", main_outcome AS "mainOutcome", priority1_task_id AS "priority1TaskId",
                       priority2_task_id AS "priority2TaskId", priority3_task_id AS "priority3TaskId",
                       planned_focus_minutes AS "plannedFocusMinutes", rest_note AS "restNote", intention,
                       committed_at AS "committedAt", source, updated_at AS "updatedAt"
                FROM daily_plans WHERE user_id = ? AND plan_date = ?""", userId, date);
    }

    /** Honest realism checks. Pure so it can be unit tested. */
    static List<String> warnings(UserSettings s, int plannedFocus, List<Map<String, Object>> blocks) {
        List<String> w = new ArrayList<>();
        if (plannedFocus > MAX_SUSTAINABLE_FOCUS) {
            w.add("More than " + MAX_SUSTAINABLE_FOCUS / 60 + " hours of deep focus in one day is rarely sustainable. Consider a smaller target.");
        }
        int awake = s.getSleepMinute() > s.getWakeMinute() ? s.getSleepMinute() - s.getWakeMinute()
                : 1440 - s.getWakeMinute() + s.getSleepMinute();
        int busy = 0;
        int rest = 0;
        for (Map<String, Object> b : blocks) {
            if ("RESCHEDULED".equals(b.get("status"))) {
                continue;
            }
            int len = Db.intVal(b.get("endMinute")) - Db.intVal(b.get("startMinute"));
            String kind = (String) b.get("kind");
            if (List.of("BREAK", "REST", "PERSONAL").contains(kind)) {
                rest += len;
            } else {
                busy += len;
            }
        }
        if (busy > awake - 120) {
            w.add("The scheduled blocks fill almost all of your waking hours. Leave room for meals, rest and the unexpected.");
        }
        if (busy >= 6 * 60 && rest < 30) {
            w.add("Long day with no breaks planned. Short breaks help you keep focus later in the day.");
        }
        return w;
    }

    @Transactional
    public Map<String, Object> savePlan(String userId, LocalDate date, PlanRequest r, boolean commit) {
        Set<String> ids = new LinkedHashSet<>();
        for (String t : new String[]{r.priority1TaskId(), r.priority2TaskId(), r.priority3TaskId()}) {
            if (t != null) {
                Db.requireOwned(jdbc, "tasks", t, userId, "Task");
                if (!ids.add(t)) {
                    throw ApiException.validation("priority1TaskId", "the same task is used twice");
                }
            }
        }
        Instant now = clock.instant();
        int n = Db.update(jdbc, """
                UPDATE daily_plans SET main_outcome=?, priority1_task_id=?, priority2_task_id=?, priority3_task_id=?,
                    planned_focus_minutes=?, rest_note=?, intention=?, source='USER',
                    committed_at = CASE WHEN ? THEN coalesce(committed_at, ?) ELSE committed_at END, updated_at=?
                WHERE user_id=? AND plan_date=?""",
                Db.blankToNull(r.mainOutcome()), r.priority1TaskId(), r.priority2TaskId(), r.priority3TaskId(), r.plannedFocusMinutes(),
                Db.blankToNull(r.restNote()), Db.blankToNull(r.intention()), commit, now, now, userId, date);
        if (n == 0) {
            Db.update(jdbc, """
                    INSERT INTO daily_plans (id, user_id, plan_date, main_outcome, priority1_task_id, priority2_task_id, priority3_task_id,
                        planned_focus_minutes, rest_note, intention, committed_at, source, created_at, updated_at)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,'USER',?,?)""",
                    Ids.newId(), userId, date, Db.blankToNull(r.mainOutcome()), r.priority1TaskId(), r.priority2TaskId(),
                    r.priority3TaskId(), r.plannedFocusMinutes(), Db.blankToNull(r.restNote()), Db.blankToNull(r.intention()),
                    commit ? now : null, now, now);
        }
        // priority tasks become scheduled for that day so they show up in "today"
        for (String t : ids) {
            Db.update(jdbc, "UPDATE tasks SET scheduled_date = ? WHERE id = ? AND user_id = ? AND status IN ('TODO','IN_PROGRESS')", date, t, userId);
        }
        return day(userId, date);
    }

    /**
     * Builds a DRAFT plan for {@code date} from what is actually open: unfinished priorities first, then overdue/due,
     * then scheduled, then highest priority. Focus target = recent average (never more than the sustainable cap).
     * Never overwrites a plan the user committed; the user edits and commits the draft.
     */
    @Transactional
    public Map<String, Object> draft(String userId, LocalDate date) {
        Optional<Map<String, Object>> existing = planRow(userId, date);
        if (existing.isPresent() && existing.get().get("committedAt") != null) {
            return day(userId, date);
        }
        LocalDate prev = date.minusDays(1);
        List<String> carry = new ArrayList<>();
        planRow(userId, prev).ifPresent(p -> {
            for (String k : List.of("priority1TaskId", "priority2TaskId", "priority3TaskId")) {
                if (p.get(k) != null) {
                    carry.add((String) p.get(k));
                }
            }
        });
        List<String> candidates = jdbc.queryForList("""
                SELECT id FROM tasks WHERE user_id = ? AND status IN ('TODO','IN_PROGRESS')
                ORDER BY coalesce(id IN (?, ?, ?), false) DESC, (due_date <= ?) DESC NULLS LAST, (scheduled_date = ?) DESC NULLS LAST, priority,
                         due_date NULLS LAST, created_at LIMIT 3""", String.class,
                userId, at(carry, 0), at(carry, 1), at(carry, 2), Db.date(date.plusDays(1)), Db.date(date));
        long recent = Db.count(jdbc, """
                SELECT coalesce(avg(m), 0) FROM (SELECT sum(focused_seconds) / 60 AS m FROM focus_sessions
                  WHERE user_id = ? AND local_date BETWEEN ? AND ? AND status IN ('COMPLETED','ABANDONED') GROUP BY local_date) d""",
                userId, date.minusDays(7), prev);
        UserSettings s = settings.entity(userId);
        int focus = (int) Math.min(MAX_SUSTAINABLE_FOCUS, Math.max(s.getDefaultFocusMinutes(), Math.round(recent * 1.1 / 15.0) * 15));
        String improve = Db.one(jdbc, "SELECT improve FROM journal_entries WHERE user_id = ? AND kind = 'DAILY_REVIEW' AND entry_date = ?",
                userId, prev).map(r -> (String) r.get("improve")).orElse(null);
        String outcome = candidates.isEmpty() ? null
                : jdbc.queryForObject("SELECT title FROM tasks WHERE id = ?", String.class, candidates.get(0));
        Instant now = clock.instant();
        Db.update(jdbc, "DELETE FROM daily_plans WHERE user_id = ? AND plan_date = ? AND committed_at IS NULL", userId, date);
        Db.update(jdbc, """
                INSERT INTO daily_plans (id, user_id, plan_date, main_outcome, priority1_task_id, priority2_task_id, priority3_task_id,
                    planned_focus_minutes, intention, source, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,'DRAFT',?,?)""",
                Ids.newId(), userId, date, outcome, at(candidates, 0), at(candidates, 1), at(candidates, 2), focus,
                improve == null ? null : improve.length() > 300 ? improve.substring(0, 300) : improve, now, now);
        return day(userId, date);
    }

    private static String at(List<String> l, int i) {
        return i < l.size() ? l.get(i) : null;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> blocks(String userId, LocalDate date) {
        return Db.list(jdbc, "SELECT " + BLOCK_COLUMNS + " FROM time_blocks b LEFT JOIN tasks t ON t.id = b.task_id "
                + "WHERE b.user_id = ? AND b.block_date = ? ORDER BY b.start_minute", userId, date);
    }

    @Transactional
    public Map<String, Object> addBlock(String userId, LocalDate date, BlockRequest r) {
        validateBlock(userId, date, r.startMinute(), r.endMinute(), null);
        Db.requireOwnedOrNull(jdbc, "tasks", r.taskId(), userId, "Task");
        Instant now = clock.instant();
        Db.update(jdbc, """
                INSERT INTO time_blocks (id, user_id, block_date, start_minute, end_minute, kind, label, task_id, status, created_at, updated_at)
                VALUES (?,?,?,?,?,?,?,?,'PLANNED',?,?)""",
                Ids.newId(), userId, date, r.startMinute(), r.endMinute(), r.kind(), r.label().trim(), r.taskId(), now, now);
        return day(userId, date);
    }

    @Transactional
    public Map<String, Object> updateBlock(String userId, String id, BlockRequest r) {
        Db.requireOwned(jdbc, "time_blocks", id, userId, "Time block");
        LocalDate date = blockDate(id);
        validateBlock(userId, date, r.startMinute(), r.endMinute(), id);
        Db.requireOwnedOrNull(jdbc, "tasks", r.taskId(), userId, "Task");
        Db.update(jdbc, "UPDATE time_blocks SET start_minute=?, end_minute=?, kind=?, label=?, task_id=?, updated_at=? WHERE id=? AND user_id=?",
                r.startMinute(), r.endMinute(), r.kind(), r.label().trim(), r.taskId(), clock.instant(), id, userId);
        return day(userId, date);
    }

    @Transactional
    public Map<String, Object> setBlockStatus(String userId, String id, BlockStatusRequest r) {
        Db.requireOwned(jdbc, "time_blocks", id, userId, "Time block");
        Map<String, Object> b = Db.one(jdbc, "SELECT block_date AS d, start_minute AS s, end_minute AS e, kind, label, task_id AS t FROM time_blocks WHERE id = ?", id).orElseThrow();
        LocalDate date = (LocalDate) b.get("d");
        if ("RESCHEDULED".equals(r.status())) {
            if (r.rescheduleToMinute() == null) {
                throw ApiException.validation("rescheduleToMinute", "is required to reschedule");
            }
            LocalDate target = r.rescheduleToDate() == null ? date : r.rescheduleToDate();
            int len = Db.intVal(b.get("e")) - Db.intVal(b.get("s"));
            int start = r.rescheduleToMinute();
            int end = Math.min(1440, start + len);
            validateBlock(userId, target, start, end, id);
            Instant now = clock.instant();
            Db.update(jdbc, """
                    INSERT INTO time_blocks (id, user_id, block_date, start_minute, end_minute, kind, label, task_id, status, created_at, updated_at)
                    VALUES (?,?,?,?,?,?,?,?,'PLANNED',?,?)""", Ids.newId(), userId, target, start, end, b.get("kind"), b.get("label"), b.get("t"), now, now);
        }
        Db.update(jdbc, "UPDATE time_blocks SET status = ?, review_note = coalesce(?, review_note), updated_at = ? WHERE id = ? AND user_id = ?",
                r.status(), Db.blankToNull(r.reviewNote()), clock.instant(), id, userId);
        return day(userId, date);
    }

    @Transactional
    public Map<String, Object> deleteBlock(String userId, String id) {
        Db.requireOwned(jdbc, "time_blocks", id, userId, "Time block");
        LocalDate date = blockDate(id);
        Db.update(jdbc, "DELETE FROM time_blocks WHERE id = ? AND user_id = ?", id, userId);
        return day(userId, date);
    }

    private LocalDate blockDate(String id) {
        return jdbc.queryForObject("SELECT block_date FROM time_blocks WHERE id = ?", java.sql.Date.class, id).toLocalDate();
    }

    private void validateBlock(String userId, LocalDate date, int start, int end, String excludeId) {
        if (end <= start) {
            throw ApiException.validation("endMinute", "must be after the start");
        }
        long overlaps = Db.count(jdbc, """
                SELECT count(*) FROM time_blocks WHERE user_id = ? AND block_date = ? AND status <> 'RESCHEDULED'
                  AND start_minute < ? AND end_minute > ? AND (?::varchar IS NULL OR id <> ?)""",
                userId, date, end, start, excludeId, excludeId);
        if (overlaps > 0) {
            throw ApiException.validation("startMinute", "overlaps another block - adjust the times");
        }
    }

    /** Current and next block for today (hourly accountability). */
    @Transactional(readOnly = true)
    public Map<String, Object> now(String userId) {
        LocalDate today = settings.today(userId);
        int minute = TimeMath.minuteOfDay(clock.instant(), settings.zone(userId));
        List<Map<String, Object>> blocks = blocks(userId, today).stream().filter(b -> !"RESCHEDULED".equals(b.get("status"))).toList();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("minute", minute);
        out.put("current", blocks.stream().filter(b -> Db.intVal(b.get("startMinute")) <= minute && Db.intVal(b.get("endMinute")) > minute)
                .findFirst().orElse(null));
        out.put("next", blocks.stream().filter(b -> Db.intVal(b.get("startMinute")) > minute).findFirst().orElse(null));
        out.put("needsReview", blocks.stream().filter(b -> Db.intVal(b.get("endMinute")) <= minute
                && List.of("PLANNED", "STARTED").contains(b.get("status"))).toList());
        return out;
    }
}
