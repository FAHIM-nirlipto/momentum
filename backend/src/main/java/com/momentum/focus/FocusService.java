package com.momentum.focus;

import com.momentum.common.Db;
import com.momentum.common.Ids;
import com.momentum.common.TimeMath;
import com.momentum.common.error.ApiException;
import com.momentum.focus.FocusDtos.CompleteRequest;
import com.momentum.focus.FocusDtos.DistractionRequest;
import com.momentum.focus.FocusDtos.StartRequest;
import com.momentum.growth.XpService;
import com.momentum.user.domain.UserSettings;
import com.momentum.user.service.SettingsService;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Deep focus sessions. One live (running or paused) session per user, enforced by a partial unique index.
 * All timing is derived from timestamps ({@link FocusClock}); the client only renders what the server computes.
 */
@Service
public class FocusService {

    /** A live session untouched this long after its expected end is closed automatically. */
    static final long STALE_SECONDS = 12 * 3600;
    static final String DEEP_WORK_CATEGORY = "00000000-0000-0000-0000-00000000c001";

    private final JdbcTemplate jdbc;
    private final SettingsService settings;
    private final XpService xp;
    private final Clock clock;

    public FocusService(JdbcTemplate jdbc, SettingsService settings, XpService xp, Clock clock) {
        this.jdbc = jdbc;
        this.settings = settings;
        this.xp = xp;
        this.clock = clock;
    }

    private static final String COLUMNS = """
            f.id, f.task_id AS "taskId", t.title AS "taskTitle", f.goal_id AS "goalId", g.title AS "goalTitle", f.intention, f.mode,
            f.planned_seconds AS "plannedSeconds", f.break_seconds AS "breakSeconds", f.status, f.started_at AS "startedAt",
            f.paused_at AS "pausedAt", f.paused_seconds AS "pausedSeconds", f.pause_count AS "pauseCount", f.ended_at AS "endedAt",
            f.focused_seconds AS "focusedSeconds", f.local_date AS "localDate", f.outcome, f.quality, f.energy,
            f.review_note AS "reviewNote", f.sound, f.ritual_done AS "ritualDone", f.depth, f.park_note AS "parkNote",
            (SELECT count(*) FROM distraction_events d WHERE d.session_id = f.id) AS "interruptions\"""";
    private static final String FROM = " FROM focus_sessions f LEFT JOIN tasks t ON t.id = f.task_id LEFT JOIN goals g ON g.id = f.goal_id ";

    public boolean hasLiveSession(String userId) {
        return Db.count(jdbc, "SELECT count(*) FROM focus_sessions WHERE user_id = ? AND status IN ('RUNNING','PAUSED')", userId) > 0;
    }

    @Transactional
    public Map<String, Object> start(String userId, StartRequest r) {
        if ("TIMER".equals(r.mode()) && r.plannedMinutes() == null) {
            throw ApiException.validation("plannedMinutes", "is required for a timed session");
        }
        Db.requireOwnedOrNull(jdbc, "tasks", r.taskId(), userId, "Task");
        Db.requireOwnedOrNull(jdbc, "goals", r.goalId(), userId, "Goal");
        current(userId); // closes a stale session first, if any
        if (hasLiveSession(userId)) {
            throw ApiException.conflict("A focus session is already running. Finish or abandon it first.");
        }
        UserSettings s = settings.entity(userId);
        ZoneId zone = s.zone();
        Instant now = clock.instant();
        String goalId = r.goalId();
        if (goalId == null && r.taskId() != null) {
            goalId = jdbc.queryForObject("SELECT goal_id FROM tasks WHERE id = ?", String.class, r.taskId());
        }
        // a running manual timer would double count this time
        Db.update(jdbc, "UPDATE time_entries SET ended_at = ?, updated_at = ? WHERE user_id = ? AND ended_at IS NULL AND started_at < ?",
                now, now, userId, now);
        String id = Ids.newId();
        try {
            Db.update(jdbc, """
                    INSERT INTO focus_sessions (id, user_id, task_id, goal_id, intention, mode, planned_seconds, break_seconds, status,
                        started_at, local_date, start_minute, sound, ritual_done, depth, created_at, updated_at)
                    VALUES (?,?,?,?,?,?,?,?,'RUNNING',?,?,?,?,?,?,?,?)""",
                    id, userId, r.taskId(), goalId, r.intention().trim(), r.mode(),
                    "TIMER".equals(r.mode()) ? r.plannedMinutes() * 60 : null,
                    (r.breakMinutes() == null ? s.getDefaultBreakMinutes() : r.breakMinutes()) * 60,
                    now, TimeMath.localDate(now, zone), TimeMath.minuteOfDay(now, zone),
                    r.sound() == null ? s.getFocusSound() : r.sound(), r.ritualDone(), r.depth() == null ? "DEEP" : r.depth(), now, now);
        } catch (DuplicateKeyException e) {
            throw ApiException.conflict("A focus session is already running. Finish or abandon it first.");
        }
        if (r.taskId() != null) {
            Db.update(jdbc, "UPDATE tasks SET status = 'IN_PROGRESS', updated_at = ? WHERE id = ? AND status = 'TODO'", now, r.taskId());
        }
        return get(userId, id);
    }

    /** The live session with server-computed timing, or null. Stale sessions are closed honestly on the way. */
    @Transactional
    public Map<String, Object> current(String userId) {
        Optional<Map<String, Object>> live = Db.one(jdbc, "SELECT " + COLUMNS + FROM
                + "WHERE f.user_id = ? AND f.status IN ('RUNNING','PAUSED')", userId);
        if (live.isEmpty()) {
            return null;
        }
        Map<String, Object> s = live.get();
        Instant now = clock.instant();
        long elapsed = elapsed(s, now);
        Integer planned = (Integer) s.get("plannedSeconds");
        long expected = planned != null ? planned : 8 * 3600;
        if (elapsed - expected > STALE_SECONDS || (s.get("pausedAt") != null
                && java.time.Duration.between((Instant) s.get("pausedAt"), now).getSeconds() > STALE_SECONDS)) {
            closeStale(userId, s, now);
            return null;
        }
        return withTiming(s, now);
    }

    private void closeStale(String userId, Map<String, Object> s, Instant now) {
        boolean timer = s.get("plannedSeconds") != null;
        Instant end = s.get("pausedAt") != null ? (Instant) s.get("pausedAt") : now;
        long credited = timer ? FocusClock.creditedSeconds((Integer) s.get("plannedSeconds"), elapsed(s, end)) : 0;
        Db.update(jdbc, """
                UPDATE focus_sessions SET status = ?, ended_at = ?, focused_seconds = ?, paused_at = NULL,
                    review_note = coalesce(review_note, ?), updated_at = ? WHERE id = ? AND user_id = ?""",
                timer ? "COMPLETED" : "ABANDONED", end, credited,
                timer ? "Closed automatically after the timer ended." : "Closed automatically - the session was left open, so its time is not counted.",
                now, s.get("id"), userId);
    }

    private static long elapsed(Map<String, Object> s, Instant now) {
        return FocusClock.elapsedSeconds((Instant) s.get("startedAt"), Db.longVal(s.get("pausedSeconds")),
                (Instant) s.get("pausedAt"), (Instant) s.get("endedAt"), now);
    }

    private Map<String, Object> withTiming(Map<String, Object> s, Instant now) {
        long elapsed = elapsed(s, now);
        Integer planned = (Integer) s.get("plannedSeconds");
        boolean live = "RUNNING".equals(s.get("status")) || "PAUSED".equals(s.get("status"));
        s.put("serverNow", now);
        s.put("elapsedSeconds", live ? elapsed : Db.longVal(s.get("focusedSeconds")));
        s.put("remainingSeconds", live ? FocusClock.remainingSeconds(planned, elapsed) : null);
        s.put("endsAt", live ? FocusClock.endsAt(planned, elapsed, s.get("pausedAt") != null, now) : null);
        s.put("timeUp", live && planned != null && elapsed >= planned);
        return s;
    }

    @Transactional
    public Map<String, Object> get(String userId, String id) {
        Map<String, Object> s = Db.one(jdbc, "SELECT " + COLUMNS + FROM + "WHERE f.id = ? AND f.user_id = ?", id, userId)
                .orElseThrow(() -> ApiException.notFound("Focus session"));
        withTiming(s, clock.instant());
        s.put("distractions", Db.list(jdbc, """
                SELECT d.id, d.category, c.label, d.trigger_source AS "triggerSource", d.acted_on AS "actedOn",
                       d.minutes_lost AS "minutesLost", d.note, d.occurred_at AS "occurredAt"
                FROM distraction_events d JOIN distraction_categories c ON c.code = d.category
                WHERE d.session_id = ? AND d.user_id = ? ORDER BY d.occurred_at""", id, userId));
        return s;
    }

    private Map<String, Object> requireLive(String userId, String id) {
        Map<String, Object> s = Db.one(jdbc, "SELECT " + COLUMNS + FROM + "WHERE f.id = ? AND f.user_id = ?", id, userId)
                .orElseThrow(() -> ApiException.notFound("Focus session"));
        if (!List.of("RUNNING", "PAUSED").contains(s.get("status"))) {
            throw ApiException.conflict("This session has already ended.");
        }
        return s;
    }

    @Transactional
    public Map<String, Object> pause(String userId, String id) {
        Map<String, Object> s = requireLive(userId, id);
        if ("RUNNING".equals(s.get("status"))) {
            Instant now = clock.instant();
            Db.update(jdbc, "UPDATE focus_sessions SET status = 'PAUSED', paused_at = ?, pause_count = pause_count + 1, updated_at = ? WHERE id = ?",
                    now, now, id);
        }
        return get(userId, id);
    }

    @Transactional
    public Map<String, Object> resume(String userId, String id) {
        Map<String, Object> s = requireLive(userId, id);
        if ("PAUSED".equals(s.get("status"))) {
            closePause(id, (Instant) s.get("pausedAt"), clock.instant());
        }
        return get(userId, id);
    }

    private void closePause(String id, Instant pausedAt, Instant now) {
        long pausedFor = Math.max(0, java.time.Duration.between(pausedAt, now).getSeconds());
        Db.update(jdbc, "UPDATE focus_sessions SET status = 'RUNNING', paused_at = NULL, paused_seconds = paused_seconds + ?, updated_at = ? WHERE id = ?",
                pausedFor, now, id);
    }

    @Transactional
    public Map<String, Object> extend(String userId, String id, int minutes) {
        Map<String, Object> s = requireLive(userId, id);
        if (s.get("plannedSeconds") == null) {
            throw ApiException.badRequest("Open sessions have no countdown to extend.");
        }
        Db.update(jdbc, "UPDATE focus_sessions SET planned_seconds = least(planned_seconds + ?, 28800), updated_at = ? WHERE id = ?",
                minutes * 60, clock.instant(), id);
        return get(userId, id);
    }

    @Transactional
    public Map<String, Object> complete(String userId, String id, CompleteRequest r) {
        return finish(userId, id, "COMPLETED", r.outcome(), r.quality(), r.energy(), r.reviewNote(), r.markTaskDone(), r.parkNote());
    }

    @Transactional
    public Map<String, Object> abandon(String userId, String id, String note, String parkNote) {
        return finish(userId, id, "ABANDONED", null, null, null, note, false, parkNote);
    }

    private Map<String, Object> finish(String userId, String id, String status, String outcome, Integer quality, Integer energy,
                                       String note, boolean markTaskDone, String parkNote) {
        Map<String, Object> s = requireLive(userId, id);
        Instant now = clock.instant();
        Instant pausedAt = (Instant) s.get("pausedAt");
        Instant end = pausedAt != null ? pausedAt : now; // a paused session ends where the pause began
        long credited = FocusClock.creditedSeconds((Integer) s.get("plannedSeconds"), elapsed(s, end));
        Db.update(jdbc, """
                UPDATE focus_sessions SET status = ?, ended_at = ?, paused_at = NULL, focused_seconds = ?, outcome = ?, quality = ?,
                    energy = ?, review_note = ?, park_note = ?, updated_at = ? WHERE id = ? AND user_id = ?""",
                status, end, credited, outcome, quality, energy, Db.blankToNull(note), Db.blankToNull(parkNote), now, id, userId);
        LocalDate localDate = (LocalDate) s.get("localDate");
        if (credited >= 60) {
            recordTimeEntry(userId, s, end);
        }
        if ("COMPLETED".equals(status) && credited >= 300) {
            xp.award(userId, XpService.Kind.FOCUS, id, XpService.focusXp(credited), localDate);
        }
        if (markTaskDone && s.get("taskId") != null) {
            Db.update(jdbc, "UPDATE tasks SET status = 'DONE', completed_at = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                    now, now, s.get("taskId"), userId);
            xp.award(userId, XpService.Kind.TASK, (String) s.get("taskId"), 5, localDate);
        }
        return get(userId, id);
    }

    /** Mirrors the session into time tracking (category from the task, else Deep Work) unless it would overlap. */
    private void recordTimeEntry(String userId, Map<String, Object> s, Instant end) {
        Instant start = (Instant) s.get("startedAt");
        if (Db.count(jdbc, "SELECT count(*) FROM time_entries WHERE user_id = ? AND started_at < ? AND coalesce(ended_at, ?) > ?",
                userId, end, end, start) > 0) {
            return;
        }
        String category = DEEP_WORK_CATEGORY;
        if (s.get("taskId") != null) {
            String c = Db.one(jdbc, "SELECT category_id AS c FROM tasks WHERE id = ?", s.get("taskId")).map(r -> (String) r.get("c")).orElse(null);
            if (c != null) {
                category = c;
            }
        }
        Db.update(jdbc, """
                INSERT INTO time_entries (id, user_id, category_id, task_id, focus_session_id, description, started_at, ended_at, source,
                    created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,'FOCUS',?,?) ON CONFLICT DO NOTHING""",
                Ids.newId(), userId, category, s.get("taskId"), s.get("id"), s.get("intention"), start, end, end, end);
    }

    /**
     * The "park it" note from the last session on this task (or the latest one in the past 3 days when no task is
     * given) so the user can pick up exactly where they stopped.
     */
    @Transactional(readOnly = true)
    public Map<String, Object> resumeHint(String userId, String taskId) {
        return Db.one(jdbc, """
                SELECT f.id, f.intention, f.park_note AS "parkNote", f.ended_at AS "endedAt", t.title AS "taskTitle", f.task_id AS "taskId"
                FROM focus_sessions f LEFT JOIN tasks t ON t.id = f.task_id
                WHERE f.user_id = ? AND f.park_note IS NOT NULL AND f.status IN ('COMPLETED','ABANDONED')
                  AND (CAST(? AS varchar) IS NULL OR f.task_id = ?) AND f.ended_at > ?
                ORDER BY f.ended_at DESC LIMIT 1""", userId, taskId, taskId,
                clock.instant().minusSeconds(taskId == null ? 3 * 86400L : 60 * 86400L)).orElse(null);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> history(String userId, LocalDate from, LocalDate to) {
        return Db.list(jdbc, "SELECT " + COLUMNS + FROM + """
                WHERE f.user_id = ? AND f.local_date BETWEEN ? AND ? AND f.status IN ('COMPLETED','ABANDONED')
                ORDER BY f.started_at DESC LIMIT 300""", userId, from, to);
    }

    @Transactional
    public Map<String, Object> recordDistraction(String userId, String sessionId, DistractionRequest r, String source) {
        if (!settings.entity(userId).isTrackDistractions()) {
            throw ApiException.forbidden("Distraction tracking is switched off in your privacy settings.");
        }
        if (sessionId != null) {
            requireLive(userId, sessionId);
        }
        String trigger = r.triggerSource() != null ? r.triggerSource()
                : jdbc.queryForObject("SELECT source FROM distraction_categories WHERE code = ?", String.class, r.category());
        Instant now = clock.instant();
        ZoneId zone = settings.zone(userId);
        String id = Ids.newId();
        Db.update(jdbc, """
                INSERT INTO distraction_events (id, user_id, session_id, category, trigger_source, acted_on, minutes_lost, note, source,
                    occurred_at, local_date, local_minute) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
                id, userId, sessionId, r.category(), trigger, r.actedOn(), r.minutesLost(), Db.blankToNull(r.note()), source,
                now, TimeMath.localDate(now, zone), TimeMath.minuteOfDay(now, zone));
        String inboxTask = null;
        if (r.toInbox() && r.note() != null && !r.note().isBlank()) {
            // Capture the thought instead of acting on it: it waits in the task inbox until the session is over.
            inboxTask = Ids.newId();
            Db.update(jdbc, """
                    INSERT INTO tasks (id, user_id, title, notes, status, priority, created_at, updated_at)
                    VALUES (?,?,?,?,'TODO',2,?,?)""", inboxTask, userId, r.note().trim(), "Captured during a focus session", now, now);
            Db.update(jdbc, "UPDATE distraction_events SET task_id = ? WHERE id = ?", inboxTask, id);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", id);
        out.put("inboxTaskId", inboxTask);
        out.put("category", r.category());
        out.put("triggerSource", trigger);
        out.put("message", sessionId == null ? "Noted. Awareness is the first step."
                : "Noted. Take a breath and return to: " + jdbc.queryForObject("SELECT intention FROM focus_sessions WHERE id = ?", String.class, sessionId));
        return out;
    }

    /** Focus analytics. "Time in session" is reported as such - it is not proof of attention. */
    @Transactional(readOnly = true)
    public Map<String, Object> stats(String userId, int days) {
        LocalDate to = settings.today(userId);
        LocalDate from = to.minusDays(days - 1L);
        Map<String, Object> out = new LinkedHashMap<>(Db.one(jdbc, """
                SELECT coalesce(sum(focused_seconds),0) / 60 AS "totalMinutes",
                       count(*) FILTER (WHERE status = 'COMPLETED') AS "completed",
                       count(*) FILTER (WHERE status = 'ABANDONED') AS "abandoned",
                       coalesce(round(avg(focused_seconds) FILTER (WHERE status = 'COMPLETED') / 60.0, 1), 0) AS "avgMinutes",
                       coalesce(max(focused_seconds), 0) / 60 AS "longestMinutes",
                       count(DISTINCT local_date) AS "daysWithFocus",
                       round(avg(quality), 2) AS "avgQuality",
                       count(*) FILTER (WHERE outcome = 'YES') AS "outcomeYes",
                       count(*) FILTER (WHERE outcome = 'PARTLY') AS "outcomePartly",
                       count(*) FILTER (WHERE outcome = 'NO') AS "outcomeNo",
                       coalesce(sum(focused_seconds) FILTER (WHERE depth = 'DEEP'),0) / 60 AS "deepMinutes",
                       coalesce(sum(focused_seconds) FILTER (WHERE depth = 'SHALLOW'),0) / 60 AS "shallowMinutes",
                       count(*) FILTER (WHERE ritual_done) AS "ritualSessions",
                       round(avg(quality) FILTER (WHERE ritual_done), 2) AS "qualityWithRitual",
                       round(avg(quality) FILTER (WHERE NOT ritual_done), 2) AS "qualityWithoutRitual"
                FROM focus_sessions WHERE user_id = ? AND local_date BETWEEN ? AND ? AND status IN ('COMPLETED','ABANDONED')""",
                userId, from, to).orElseThrow());
        long total = Db.longVal(out.get("totalMinutes"));
        long interruptions = Db.count(jdbc, """
                SELECT count(*) FROM distraction_events d JOIN focus_sessions f ON f.id = d.session_id
                WHERE d.user_id = ? AND f.local_date BETWEEN ? AND ?""", userId, from, to);
        out.put("days", days);
        out.put("from", from);
        out.put("to", to);
        out.put("interruptions", interruptions);
        out.put("interruptionsPerHour", total == 0 ? 0 : Math.round(interruptions * 600.0 / total) / 10.0);
        long sessions = Db.longVal(out.get("completed")) + Db.longVal(out.get("abandoned"));
        out.put("completionRate", sessions == 0 ? null : Math.round(Db.longVal(out.get("completed")) * 100.0 / sessions));
        out.put("consistency", Math.round(Db.longVal(out.get("daysWithFocus")) * 100.0 / days));
        out.put("daily", Db.list(jdbc, """
                SELECT d::date AS date, coalesce(sum(f.focused_seconds),0) / 60 AS minutes, count(f.id) AS sessions
                FROM generate_series(?::date, ?::date, interval '1 day') d
                LEFT JOIN focus_sessions f ON f.local_date = d::date AND f.user_id = ? AND f.status IN ('COMPLETED','ABANDONED')
                GROUP BY d ORDER BY d""", from, to, userId));
        List<Map<String, Object>> byHour = Db.list(jdbc, """
                SELECT start_minute / 60 AS hour, sum(focused_seconds) / 60 AS minutes, count(*) AS sessions,
                       round(avg(quality), 2) AS quality
                FROM focus_sessions WHERE user_id = ? AND local_date BETWEEN ? AND ? AND status IN ('COMPLETED','ABANDONED')
                GROUP BY 1 ORDER BY 1""", userId, from, to);
        out.put("byHour", byHour);
        out.put("bestHour", byHour.stream().max((a, b) -> Long.compare(Db.longVal(a.get("minutes")), Db.longVal(b.get("minutes"))))
                .map(h -> h.get("hour")).orElse(null));
        out.put("topDistractions", Db.list(jdbc, """
                SELECT d.category, c.label, count(*) AS count, sum(d.minutes_lost) AS "minutesLost"
                FROM distraction_events d JOIN distraction_categories c ON c.code = d.category
                WHERE d.user_id = ? AND d.local_date BETWEEN ? AND ? GROUP BY d.category, c.label ORDER BY count(*) DESC LIMIT 6""",
                userId, from, to));
        List<Map<String, Object>> weekly = new ArrayList<>(Db.list(jdbc, """
                SELECT date_trunc('week', local_date)::date AS week, sum(focused_seconds) / 60 AS minutes
                FROM focus_sessions WHERE user_id = ? AND local_date BETWEEN ? AND ? AND status IN ('COMPLETED','ABANDONED')
                GROUP BY 1 ORDER BY 1""", userId, from, to));
        out.put("weekly", weekly);
        out.put("note", "Minutes are time spent inside focus sessions. They are not proof of attention - your own quality "
                + "ratings and recorded interruptions tell that part of the story.");
        return out;
    }
}
