package com.momentum.reflection;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.momentum.common.Db;
import com.momentum.common.Ids;
import com.momentum.common.error.ApiException;
import com.momentum.growth.XpService;
import com.momentum.habit.HabitService;
import com.momentum.reflection.ReflectionDtos.DailyReviewRequest;
import com.momentum.reflection.ReflectionDtos.FreeEntryRequest;
import com.momentum.reflection.ReflectionDtos.WeeklyReviewRequest;
import com.momentum.user.service.SettingsService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Private journal (evening review + free entries) and the weekly review. The weekly review stores a frozen snapshot
 * of that week's real numbers next to the user's own words, so the record stays honest later.
 */
@Service
public class ReflectionService {

    private final JdbcTemplate jdbc;
    private final SettingsService settings;
    private final HabitService habits;
    private final XpService xp;
    private final ObjectMapper mapper;
    private final Clock clock;

    public ReflectionService(JdbcTemplate jdbc, SettingsService settings, HabitService habits, XpService xp, ObjectMapper mapper, Clock clock) {
        this.jdbc = jdbc;
        this.settings = settings;
        this.habits = habits;
        this.xp = xp;
        this.mapper = mapper;
        this.clock = clock;
    }

    private static final String JOURNAL_COLUMNS = """
            id, entry_date AS "date", kind, accomplished, learned, lost_time AS "lostTime", distracted_by AS "distractedBy",
            habits_note AS "habitsNote", improve, grateful, body, mood, energy, highlight_done AS "highlightDone", created_at AS "createdAt", updated_at AS "updatedAt\"""";

    @Transactional(readOnly = true)
    public List<Map<String, Object>> journal(String userId, LocalDate from, LocalDate to) {
        return Db.list(jdbc, "SELECT " + JOURNAL_COLUMNS + " FROM journal_entries WHERE user_id = ? AND entry_date BETWEEN ? AND ? "
                + "ORDER BY entry_date DESC, created_at DESC", userId, from, to);
    }

    /** The evening review for a day + an automatic summary of what actually happened (to prompt honest reflection). */
    @Transactional(readOnly = true)
    public Map<String, Object> daily(String userId, LocalDate date) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("date", date);
        out.put("entry", Db.one(jdbc, "SELECT " + JOURNAL_COLUMNS + " FROM journal_entries WHERE user_id = ? AND entry_date = ? AND kind = 'DAILY_REVIEW'",
                userId, date).orElse(null));
        out.put("summary", daySummary(userId, date));
        return out;
    }

    Map<String, Object> daySummary(String userId, LocalDate date) {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("tasksDone", Db.list(jdbc, """
                SELECT title FROM tasks WHERE user_id = ? AND status = 'DONE' AND completed_at IS NOT NULL
                  AND (completed_at AT TIME ZONE ?)::date = ? ORDER BY completed_at""", userId, settings.zone(userId).getId(), date)
                .stream().map(r -> r.get("title")).toList());
        s.put("focusMinutes", Db.count(jdbc, """
                SELECT coalesce(sum(focused_seconds),0) / 60 FROM focus_sessions WHERE user_id = ? AND local_date = ?
                  AND status IN ('COMPLETED','ABANDONED')""", userId, date));
        s.put("focusSessions", Db.count(jdbc, "SELECT count(*) FROM focus_sessions WHERE user_id = ? AND local_date = ? AND status = 'COMPLETED'", userId, date));
        s.put("habitsDone", Db.list(jdbc, """
                SELECT h.title, l.status FROM habit_logs l JOIN habits h ON h.id = l.habit_id WHERE l.user_id = ? AND l.log_date = ?
                ORDER BY h.title""", userId, date));
        s.put("distractions", Db.list(jdbc, """
                SELECT c.label, count(*) AS count FROM distraction_events d JOIN distraction_categories c ON c.code = d.category
                WHERE d.user_id = ? AND d.local_date = ? GROUP BY c.label ORDER BY 2 DESC""", userId, date));
        s.put("learningMinutes", Db.count(jdbc, "SELECT coalesce(sum(minutes),0) FROM learning_sessions WHERE user_id = ? AND local_date = ?", userId, date));
        s.put("plan", Db.one(jdbc, "SELECT main_outcome AS \"mainOutcome\", planned_focus_minutes AS \"plannedFocusMinutes\" FROM daily_plans WHERE user_id = ? AND plan_date = ?",
                userId, date).orElse(null));
        return s;
    }

    @Transactional
    public Map<String, Object> saveDaily(String userId, LocalDate date, DailyReviewRequest r) {
        if (date.isAfter(settings.today(userId).plusDays(1))) {
            throw ApiException.validation("date", "can't review a future day");
        }
        Instant now = clock.instant();
        int n = Db.update(jdbc, """
                UPDATE journal_entries SET accomplished=?, learned=?, lost_time=?, distracted_by=?, habits_note=?, improve=?, grateful=?, body=?,
                    mood=?, energy=?, highlight_done=?, updated_at=? WHERE user_id=? AND entry_date=? AND kind='DAILY_REVIEW'""",
                Db.blankToNull(r.accomplished()), Db.blankToNull(r.learned()), Db.blankToNull(r.lostTime()), Db.blankToNull(r.distractedBy()),
                Db.blankToNull(r.habitsNote()), Db.blankToNull(r.improve()), Db.blankToNull(r.grateful()), Db.blankToNull(r.body()),
                r.mood(), r.energy(), r.highlightDone(), now, userId, date);
        if (n == 0) {
            Db.update(jdbc, """
                    INSERT INTO journal_entries (id, user_id, entry_date, kind, accomplished, learned, lost_time, distracted_by, habits_note,
                        improve, grateful, body, mood, energy, highlight_done, created_at, updated_at)
                    VALUES (?,?,?,'DAILY_REVIEW',?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                    Ids.newId(), userId, date, Db.blankToNull(r.accomplished()), Db.blankToNull(r.learned()), Db.blankToNull(r.lostTime()),
                    Db.blankToNull(r.distractedBy()), Db.blankToNull(r.habitsNote()), Db.blankToNull(r.improve()), Db.blankToNull(r.grateful()),
                    Db.blankToNull(r.body()), r.mood(), r.energy(), r.highlightDone(), now, now);
        }
        xp.award(userId, XpService.Kind.DAILY_REVIEW, date.toString(), 5, date);
        return daily(userId, date);
    }

    @Transactional
    public Map<String, Object> addFree(String userId, FreeEntryRequest r) {
        String id = Ids.newId();
        Instant now = clock.instant();
        Db.update(jdbc, "INSERT INTO journal_entries (id, user_id, entry_date, kind, body, mood, energy, created_at, updated_at) VALUES (?,?,?,'FREE',?,?,?,?,?)",
                id, userId, r.date() == null ? settings.today(userId) : r.date(), r.body().trim(), r.mood(), r.energy(), now, now);
        return Db.one(jdbc, "SELECT " + JOURNAL_COLUMNS + " FROM journal_entries WHERE id = ?", id).orElseThrow();
    }

    @Transactional
    public Map<String, Object> updateFree(String userId, String id, FreeEntryRequest r) {
        Db.requireOwned(jdbc, "journal_entries", id, userId, "Journal entry");
        Db.update(jdbc, "UPDATE journal_entries SET body = ?, mood = ?, energy = ?, updated_at = ? WHERE id = ? AND user_id = ? AND kind = 'FREE'",
                r.body().trim(), r.mood(), r.energy(), clock.instant(), id, userId);
        return Db.one(jdbc, "SELECT " + JOURNAL_COLUMNS + " FROM journal_entries WHERE id = ?", id).orElseThrow();
    }

    @Transactional
    public void delete(String userId, String id) {
        Db.requireOwned(jdbc, "journal_entries", id, userId, "Journal entry");
        Db.update(jdbc, "DELETE FROM journal_entries WHERE id = ? AND user_id = ?", id, userId);
    }

    // ------------------------------------------------------------------ weekly review

    /** Live numbers for a week (Monday start) compared with the previous week. */
    @Transactional(readOnly = true)
    public Map<String, Object> weekNumbers(String userId, LocalDate weekStart) {
        Map<String, Object> cur = numbers(userId, weekStart, weekStart.plusDays(6));
        Map<String, Object> prev = numbers(userId, weekStart.minusDays(7), weekStart.minusDays(1));
        Map<String, Object> out = new LinkedHashMap<>(cur);
        Map<String, Object> delta = new LinkedHashMap<>();
        for (String k : List.of("focusMinutes", "focusSessions", "tasksDone", "learningMinutes", "distractions", "habitConsistency")) {
            Object a = cur.get(k);
            Object b = prev.get(k);
            delta.put(k, a == null || b == null ? null : Db.longVal(a) - Db.longVal(b));
        }
        out.put("previous", prev);
        out.put("delta", delta);
        return out;
    }

    private Map<String, Object> numbers(String userId, LocalDate from, LocalDate to) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("from", from);
        m.put("to", to);
        Map<String, Object> f = Db.one(jdbc, """
                SELECT coalesce(sum(focused_seconds),0) / 60 AS minutes, count(*) FILTER (WHERE status = 'COMPLETED') AS sessions,
                       coalesce(round(avg(focused_seconds) FILTER (WHERE status = 'COMPLETED') / 60.0), 0) AS avg
                FROM focus_sessions WHERE user_id = ? AND local_date BETWEEN ? AND ? AND status IN ('COMPLETED','ABANDONED')""", userId, from, to).orElseThrow();
        m.put("focusMinutes", f.get("minutes"));
        m.put("focusSessions", f.get("sessions"));
        m.put("avgFocusMinutes", f.get("avg"));
        m.put("deepMinutes", Db.count(jdbc, """
                SELECT coalesce(sum(focused_seconds),0) / 60 FROM focus_sessions WHERE user_id = ? AND local_date BETWEEN ? AND ?
                  AND status IN ('COMPLETED','ABANDONED') AND depth = 'DEEP'""", userId, from, to));
        m.put("highlightsDone", Db.count(jdbc, """
                SELECT count(*) FROM journal_entries WHERE user_id = ? AND kind = 'DAILY_REVIEW' AND entry_date BETWEEN ? AND ?
                  AND highlight_done = 'YES'""", userId, from, to));
        m.put("tasksDone", Db.count(jdbc, """
                SELECT count(*) FROM tasks WHERE user_id = ? AND status = 'DONE' AND (completed_at AT TIME ZONE ?)::date BETWEEN ? AND ?""",
                userId, settings.zone(userId).getId(), from, to));
        m.put("learningMinutes", Db.count(jdbc, "SELECT coalesce(sum(minutes),0) FROM learning_sessions WHERE user_id = ? AND local_date BETWEEN ? AND ?",
                userId, from, to));
        m.put("distractions", Db.count(jdbc, "SELECT count(*) FROM distraction_events WHERE user_id = ? AND local_date BETWEEN ? AND ?", userId, from, to));
        m.put("topDistractions", Db.list(jdbc, """
                SELECT c.label, count(*) AS count FROM distraction_events d JOIN distraction_categories c ON c.code = d.category
                WHERE d.user_id = ? AND d.local_date BETWEEN ? AND ? GROUP BY c.label ORDER BY 2 DESC LIMIT 3""", userId, from, to));
        Map<String, Object> h = Db.one(jdbc, """
                SELECT count(*) FILTER (WHERE status = 'DONE') AS done, count(*) FILTER (WHERE status = 'PARTIAL') AS partial,
                       count(*) FILTER (WHERE status IN ('MISSED','SLIP')) AS missed
                FROM habit_logs WHERE user_id = ? AND log_date BETWEEN ? AND ?""", userId, from, to).orElseThrow();
        long done = Db.longVal(h.get("done"));
        long partial = Db.longVal(h.get("partial"));
        long missed = Db.longVal(h.get("missed"));
        long logged = done + partial + missed;
        m.put("habitDone", done);
        m.put("habitPartial", partial);
        m.put("habitMissed", missed);
        m.put("habitConsistency", logged == 0 ? null : Math.round((done + partial * 0.5) * 100.0 / logged));
        m.put("milestonesDone", Db.list(jdbc, """
                SELECT ms.title, g.title AS goal FROM goal_milestones ms JOIN goals g ON g.id = ms.goal_id WHERE ms.user_id = ?
                  AND (ms.done_at AT TIME ZONE ?)::date BETWEEN ? AND ?""", userId, settings.zone(userId).getId(), from, to));
        m.put("timeByKind", Db.list(jdbc, """
                SELECT c.kind, sum(extract(epoch FROM (e.ended_at - e.started_at)))::bigint / 60 AS minutes
                FROM time_entries e JOIN activity_categories c ON c.id = e.category_id
                WHERE e.user_id = ? AND e.ended_at IS NOT NULL AND (e.started_at AT TIME ZONE ?)::date BETWEEN ? AND ?
                GROUP BY c.kind ORDER BY 2 DESC""", userId, settings.zone(userId).getId(), from, to));
        return m;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> weekly(String userId, LocalDate weekStart) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("weekStart", weekStart);
        out.put("numbers", weekNumbers(userId, weekStart));
        out.put("review", Db.one(jdbc, """
                SELECT id, week_start AS "weekStart", wins, challenges, lessons, next_focus AS "nextFocus", snapshot, decisions,
                       self_rating AS "selfRating", updated_at AS "updatedAt"
                FROM weekly_reviews WHERE user_id = ? AND week_start = ?""", userId, weekStart).map(r -> {
            try {
                r.put("snapshot", mapper.readValue((String) r.get("snapshot"), Map.class));
                r.put("decisions", r.get("decisions") == null ? List.of() : mapper.readValue((String) r.get("decisions"), List.class));
            } catch (JsonProcessingException e) {
                r.put("snapshot", null);
            }
            return r;
        }).orElse(null));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> hs = (List<Map<String, Object>>) habits.analytics(userId, 7).get("habits");
        out.put("habits", hs);
        out.put("goals", Db.list(jdbc, """
                SELECT id, title, level, target_date AS "targetDate" FROM goals WHERE user_id = ? AND status = 'ACTIVE'
                ORDER BY priority, target_date NULLS LAST LIMIT 8""", userId));
        // identity-based habits: each kept repetition this week is a piece of evidence for who the user is becoming
        out.put("identityEvidence", Db.list(jdbc, """
                SELECT h.identity_statement AS identity, h.title, count(l.id) AS evidence FROM habits h
                LEFT JOIN habit_logs l ON l.habit_id = h.id AND l.status IN ('DONE','PARTIAL') AND l.log_date BETWEEN ? AND ?
                WHERE h.user_id = ? AND h.status = 'ACTIVE' AND h.identity_statement IS NOT NULL
                GROUP BY h.id, h.identity_statement, h.title ORDER BY 3 DESC""", weekStart, weekStart.plusDays(6), userId));
        return out;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> weeklyList(String userId) {
        return Db.list(jdbc, """
                SELECT id, week_start AS "weekStart", wins, next_focus AS "nextFocus", updated_at AS "updatedAt" FROM weekly_reviews
                WHERE user_id = ? ORDER BY week_start DESC LIMIT 52""", userId);
    }

    @Transactional
    public Map<String, Object> saveWeekly(String userId, LocalDate weekStart, WeeklyReviewRequest r) {
        String snapshot;
        String decisions;
        try {
            snapshot = mapper.writeValueAsString(weekNumbers(userId, weekStart));
            decisions = r.decisions() == null ? null : mapper.writeValueAsString(r.decisions());
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
        Instant now = clock.instant();
        for (ReflectionDtos.Decision d : r.decisions() == null ? List.<ReflectionDtos.Decision>of() : r.decisions()) {
            boolean habit = d.type().equals("HABIT");
            Db.requireOwned(jdbc, habit ? "habits" : "goals", d.id(), userId, habit ? "Habit" : "Goal");
            if (d.decision().equals("PAUSE") || d.decision().equals("DROP")) {
                String status = d.decision().equals("PAUSE") ? "PAUSED" : habit ? "ARCHIVED" : "DROPPED";
                Db.update(jdbc, "UPDATE " + (habit ? "habits" : "goals") + " SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                        status, now, d.id(), userId);
            }
        }
        Db.update(jdbc, """
                INSERT INTO weekly_reviews (id, user_id, week_start, wins, challenges, lessons, next_focus, snapshot, decisions, self_rating,
                  created_at, updated_at)
                VALUES (?,?,?,?,?,?,?,?::jsonb,?::jsonb,?,?,?) ON CONFLICT (user_id, week_start) DO UPDATE SET wins = EXCLUDED.wins,
                    challenges = EXCLUDED.challenges, lessons = EXCLUDED.lessons, next_focus = EXCLUDED.next_focus, snapshot = EXCLUDED.snapshot,
                    decisions = EXCLUDED.decisions, self_rating = EXCLUDED.self_rating, updated_at = EXCLUDED.updated_at""",
                Ids.newId(), userId, weekStart, Db.blankToNull(r.wins()), Db.blankToNull(r.challenges()), Db.blankToNull(r.lessons()),
                Db.blankToNull(r.nextFocus()), snapshot, decisions, r.selfRating(), now, now);
        xp.award(userId, XpService.Kind.WEEKLY_REVIEW, weekStart.toString(), 20, settings.today(userId));
        return weekly(userId, weekStart);
    }
}
