package com.momentum.time;

import com.momentum.common.Db;
import com.momentum.common.Ids;
import com.momentum.common.error.ApiException;
import com.momentum.growth.XpService;
import com.momentum.time.TimeDtos.AuditRequest;
import com.momentum.time.TimeDtos.CategoryRequest;
import com.momentum.time.TimeDtos.EntryRequest;
import com.momentum.time.TimeDtos.TimerStartRequest;
import com.momentum.user.service.SettingsService;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Manual time tracking (timer + past entries + corrections), daily/weekly reports and the time audit. Automatic
 * tracking of apps/websites is NOT done here: only manual entries, focus sessions and (opt-in) extension usage of
 * the user's own distraction-list sites exist. Nothing is labelled "wasted" - rest and family time count as life.
 */
@Service
public class TimeService {

    private final JdbcTemplate jdbc;
    private final SettingsService settings;
    private final XpService xp;
    private final Clock clock;

    public TimeService(JdbcTemplate jdbc, SettingsService settings, XpService xp, Clock clock) {
        this.jdbc = jdbc;
        this.settings = settings;
        this.xp = xp;
        this.clock = clock;
    }

    private static final String COLUMNS = """
            e.id, e.category_id AS "categoryId", c.label AS "categoryLabel", c.kind AS "categoryKind", c.color AS "categoryColor",
            e.task_id AS "taskId", t.title AS "taskTitle", e.focus_session_id AS "focusSessionId", e.description,
            e.started_at AS "startedAt", e.ended_at AS "endedAt", e.source, e.value_rating AS "valueRating\"""";
    private static final String FROM = " FROM time_entries e JOIN activity_categories c ON c.id = e.category_id LEFT JOIN tasks t ON t.id = e.task_id ";

    @Transactional(readOnly = true)
    public List<Map<String, Object>> categories(String userId) {
        return Db.list(jdbc, """
                SELECT id, code, label, kind, color, (user_id IS NULL) AS system FROM activity_categories
                WHERE (user_id IS NULL OR user_id = ?) AND NOT archived ORDER BY sort_order, label""", userId);
    }

    @Transactional
    public List<Map<String, Object>> addCategory(String userId, CategoryRequest r) {
        String code = r.label().trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", "_");
        if (code.length() > 30) {
            code = code.substring(0, 30);
        }
        try {
            Db.update(jdbc, "INSERT INTO activity_categories (id, user_id, code, label, kind, color, sort_order) VALUES (?,?,?,?,?,?,200)",
                    Ids.newId(), userId, code, r.label().trim(), r.kind(), r.color());
        } catch (DuplicateKeyException e) {
            throw ApiException.validation("label", "you already have a category with this name");
        }
        return categories(userId);
    }

    @Transactional
    public List<Map<String, Object>> archiveCategory(String userId, String id) {
        Db.requireOwned(jdbc, "activity_categories", id, userId, "Category");
        Db.update(jdbc, "UPDATE activity_categories SET archived = TRUE WHERE id = ? AND user_id = ?", id, userId);
        return categories(userId);
    }

    private void requireCategory(String userId, String categoryId) {
        if (Db.count(jdbc, "SELECT count(*) FROM activity_categories WHERE id = ? AND (user_id IS NULL OR user_id = ?) AND NOT archived",
                categoryId, userId) == 0) {
            throw ApiException.notFound("Category");
        }
    }

    private Instant[] dayBounds(LocalDate day, ZoneId zone) {
        return new Instant[]{day.atStartOfDay(zone).toInstant(), day.plusDays(1).atStartOfDay(zone).toInstant()};
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> entries(String userId, LocalDate day) {
        Instant[] b = dayBounds(day, settings.zone(userId));
        return Db.list(jdbc, "SELECT " + COLUMNS + FROM + """
                WHERE e.user_id = ? AND e.started_at < ? AND coalesce(e.ended_at, ?) > ? ORDER BY e.started_at""",
                userId, b[1], clock.instant(), b[0]);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> running(String userId) {
        return Db.one(jdbc, "SELECT " + COLUMNS + FROM + "WHERE e.user_id = ? AND e.ended_at IS NULL", userId).map(m -> {
            m.put("serverNow", clock.instant());
            return m;
        }).orElse(null);
    }

    /** Rejects overlaps so the same minute is never counted twice. */
    private void checkOverlap(String userId, Instant start, Instant end, String excludeId) {
        long n = Db.count(jdbc, """
                SELECT count(*) FROM time_entries WHERE user_id = ? AND started_at < ? AND coalesce(ended_at, ?) > ?
                  AND (?::varchar IS NULL OR id <> ?)""", userId, end, clock.instant(), start, excludeId, excludeId);
        if (n > 0) {
            throw ApiException.validation("startedAt", "overlaps another entry - adjust the times or edit that entry");
        }
    }

    private void validateRange(Instant start, Instant end) {
        if (!end.isAfter(start)) {
            throw ApiException.validation("endedAt", "must be after the start");
        }
        if (Duration.between(start, end).toHours() >= 24) {
            throw ApiException.validation("endedAt", "an entry can be at most 24 hours long");
        }
        if (end.isAfter(clock.instant().plusSeconds(60))) {
            throw ApiException.validation("endedAt", "can't be in the future");
        }
    }

    @Transactional
    public Map<String, Object> addEntry(String userId, EntryRequest r) {
        requireCategory(userId, r.categoryId());
        Db.requireOwnedOrNull(jdbc, "tasks", r.taskId(), userId, "Task");
        validateRange(r.startedAt(), r.endedAt());
        checkOverlap(userId, r.startedAt(), r.endedAt(), null);
        String id = Ids.newId();
        Instant now = clock.instant();
        Db.update(jdbc, """
                INSERT INTO time_entries (id, user_id, category_id, task_id, description, started_at, ended_at, source, value_rating, created_at, updated_at)
                VALUES (?,?,?,?,?,?,?,'MANUAL',?,?,?)""", id, userId, r.categoryId(), r.taskId(), Db.blankToNull(r.description()),
                r.startedAt(), r.endedAt(), r.valueRating(), now, now);
        return get(userId, id);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> get(String userId, String id) {
        return Db.one(jdbc, "SELECT " + COLUMNS + FROM + "WHERE e.id = ? AND e.user_id = ?", id, userId)
                .orElseThrow(() -> ApiException.notFound("Time entry"));
    }

    @Transactional
    public Map<String, Object> updateEntry(String userId, String id, EntryRequest r) {
        Db.requireOwned(jdbc, "time_entries", id, userId, "Time entry");
        requireCategory(userId, r.categoryId());
        Db.requireOwnedOrNull(jdbc, "tasks", r.taskId(), userId, "Task");
        validateRange(r.startedAt(), r.endedAt());
        checkOverlap(userId, r.startedAt(), r.endedAt(), id);
        Db.update(jdbc, """
                UPDATE time_entries SET category_id=?, task_id=?, description=?, started_at=?, ended_at=?, value_rating=?, updated_at=?
                WHERE id=? AND user_id=?""", r.categoryId(), r.taskId(), Db.blankToNull(r.description()), r.startedAt(), r.endedAt(),
                r.valueRating(), clock.instant(), id, userId);
        return get(userId, id);
    }

    @Transactional
    public Map<String, Object> rate(String userId, String id, String rating) {
        Db.requireOwned(jdbc, "time_entries", id, userId, "Time entry");
        Db.update(jdbc, "UPDATE time_entries SET value_rating = ?, updated_at = ? WHERE id = ? AND user_id = ?", rating, clock.instant(), id, userId);
        return get(userId, id);
    }

    @Transactional
    public void deleteEntry(String userId, String id) {
        Db.requireOwned(jdbc, "time_entries", id, userId, "Time entry");
        Db.update(jdbc, "DELETE FROM time_entries WHERE id = ? AND user_id = ?", id, userId);
    }

    /** Starts a timer; a timer that is already running is stopped first (one running timer per user). */
    @Transactional
    public Map<String, Object> startTimer(String userId, TimerStartRequest r) {
        requireCategory(userId, r.categoryId());
        Db.requireOwnedOrNull(jdbc, "tasks", r.taskId(), userId, "Task");
        Instant now = clock.instant();
        stopTimer(userId, null);
        checkOverlap(userId, now, now.plusSeconds(1), null);
        String id = Ids.newId();
        Db.update(jdbc, """
                INSERT INTO time_entries (id, user_id, category_id, task_id, description, started_at, source, created_at, updated_at)
                VALUES (?,?,?,?,?,?,'TIMER',?,?)""", id, userId, r.categoryId(), r.taskId(), Db.blankToNull(r.description()), now, now, now);
        return running(userId);
    }

    /** Stops the running timer at {@code endAt} (trim idle time) or now. Entries shorter than a minute are dropped. */
    @Transactional
    public Map<String, Object> stopTimer(String userId, Instant endAt) {
        Map<String, Object> run = running(userId);
        if (run == null) {
            return null;
        }
        Instant now = clock.instant();
        Instant start = (Instant) run.get("startedAt");
        Instant end = endAt == null || endAt.isAfter(now) ? now : endAt;
        if (!end.isAfter(start.plusSeconds(59))) {
            Db.update(jdbc, "DELETE FROM time_entries WHERE id = ?", run.get("id"));
            return null;
        }
        if (Duration.between(start, end).toHours() >= 24) {
            end = start.plusSeconds(24 * 3600 - 1);
        }
        Db.update(jdbc, "UPDATE time_entries SET ended_at = ?, updated_at = ? WHERE id = ?", end, now, run.get("id"));
        return get(userId, (String) run.get("id"));
    }

    /**
     * Day report. Entries crossing midnight are clipped to the day. "untracked" is time not covered by any entry
     * (for today: only up to now) - it is reported, not judged.
     */
    @Transactional(readOnly = true)
    public Map<String, Object> dayReport(String userId, LocalDate day) {
        ZoneId zone = settings.zone(userId);
        Instant[] b = dayBounds(day, zone);
        Instant now = clock.instant();
        Instant until = now.isBefore(b[1]) ? (now.isAfter(b[0]) ? now : b[0]) : b[1];
        List<Map<String, Object>> entries = entries(userId, day);
        Map<String, long[]> byCat = new LinkedHashMap<>();
        Map<String, Map<String, Object>> catInfo = new LinkedHashMap<>();
        Map<String, Long> byKind = new LinkedHashMap<>();
        Map<String, Long> byValue = new LinkedHashMap<>();
        long tracked = 0;
        for (Map<String, Object> e : entries) {
            Instant s = max((Instant) e.get("startedAt"), b[0]);
            Instant en = min(e.get("endedAt") == null ? now : (Instant) e.get("endedAt"), b[1]);
            long sec = Math.max(0, Duration.between(s, en).getSeconds());
            tracked += sec;
            String cat = (String) e.get("categoryId");
            byCat.computeIfAbsent(cat, k -> new long[1])[0] += sec;
            catInfo.putIfAbsent(cat, Map.of("label", e.get("categoryLabel"), "kind", e.get("categoryKind"), "color", e.get("categoryColor")));
            byKind.merge((String) e.get("categoryKind"), sec, Long::sum);
            if (e.get("valueRating") != null) {
                byValue.merge((String) e.get("valueRating"), sec, Long::sum);
            }
        }
        List<Map<String, Object>> categories = new ArrayList<>();
        byCat.forEach((id, sec) -> {
            Map<String, Object> m = new LinkedHashMap<>(catInfo.get(id));
            m.put("categoryId", id);
            m.put("minutes", sec[0] / 60);
            categories.add(m);
        });
        categories.sort((x, y) -> Long.compare(Db.longVal(y.get("minutes")), Db.longVal(x.get("minutes"))));
        long elapsedDay = Math.max(0, Duration.between(b[0], until).getSeconds());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("date", day);
        out.put("dayMinutes", elapsedDay / 60);
        out.put("trackedMinutes", tracked / 60);
        out.put("untrackedMinutes", Math.max(0, elapsedDay - tracked) / 60);
        out.put("byCategory", categories);
        Map<String, Long> kindMinutes = new LinkedHashMap<>();
        byKind.forEach((k, v) -> kindMinutes.put(k, v / 60));
        out.put("byKind", kindMinutes);
        Map<String, Long> valueMinutes = new LinkedHashMap<>();
        byValue.forEach((k, v) -> valueMinutes.put(k, v / 60));
        out.put("byValue", valueMinutes);
        out.put("sleepMinutes", kindMinutes.getOrDefault("SLEEP", 0L));
        out.put("entertainmentMinutes", kindMinutes.getOrDefault("ENTERTAINMENT", 0L));
        out.put("learningMinutes", kindMinutes.getOrDefault("LEARNING", 0L));
        out.put("productiveMinutes", kindMinutes.getOrDefault("FOCUS", 0L) + kindMinutes.getOrDefault("WORK", 0L)
                + kindMinutes.getOrDefault("LEARNING", 0L));
        out.put("focusMinutes", Db.count(jdbc, """
                SELECT coalesce(sum(focused_seconds),0) / 60 FROM focus_sessions WHERE user_id = ? AND local_date = ?
                  AND status IN ('COMPLETED','ABANDONED')""", userId, day));
        out.put("interruptionMinutes", Db.count(jdbc, "SELECT coalesce(sum(minutes_lost),0) FROM distraction_events WHERE user_id = ? AND local_date = ?",
                userId, day));
        out.put("entries", entries);
        out.put("audit", audit(userId, "DAY", day));
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> weekReport(String userId, LocalDate weekStart) {
        List<Map<String, Object>> days = new ArrayList<>();
        Map<String, Long> kinds = new LinkedHashMap<>();
        long tracked = 0;
        long focus = 0;
        for (int i = 0; i < 7; i++) {
            Map<String, Object> d = dayReport(userId, weekStart.plusDays(i));
            d.remove("entries");
            d.remove("audit");
            @SuppressWarnings("unchecked")
            Map<String, Long> k = (Map<String, Long>) d.get("byKind");
            k.forEach((kk, v) -> kinds.merge(kk, v, Long::sum));
            tracked += Db.longVal(d.get("trackedMinutes"));
            focus += Db.longVal(d.get("focusMinutes"));
            days.add(d);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("weekStart", weekStart);
        out.put("days", days);
        out.put("byKind", kinds);
        out.put("trackedMinutes", tracked);
        out.put("focusMinutes", focus);
        out.put("audit", audit(userId, "WEEK", weekStart));
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> audit(String userId, String period, LocalDate start) {
        return Db.one(jdbc, """
                SELECT id, period, period_start AS "periodStart", where_it_went AS "whereItWent", meaningful, unnecessary,
                       change_next AS "changeNext", updated_at AS "updatedAt"
                FROM time_audits WHERE user_id = ? AND period = ? AND period_start = ?""", userId, period, start).orElse(null);
    }

    @Transactional
    public Map<String, Object> saveAudit(String userId, String period, LocalDate start, AuditRequest r) {
        Instant now = clock.instant();
        String id = Ids.newId();
        Db.update(jdbc, """
                INSERT INTO time_audits (id, user_id, period, period_start, where_it_went, meaningful, unnecessary, change_next, created_at, updated_at)
                VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT (user_id, period, period_start) DO UPDATE SET where_it_went = EXCLUDED.where_it_went,
                    meaningful = EXCLUDED.meaningful, unnecessary = EXCLUDED.unnecessary, change_next = EXCLUDED.change_next,
                    updated_at = EXCLUDED.updated_at""",
                id, userId, period, start, Db.blankToNull(r.whereItWent()), Db.blankToNull(r.meaningful()), Db.blankToNull(r.unnecessary()),
                Db.blankToNull(r.changeNext()), now, now);
        xp.award(userId, XpService.Kind.TIME_AUDIT, period + ":" + start, 5, settings.today(userId));
        return audit(userId, period, start);
    }

    private static Instant max(Instant a, Instant b) {
        return a.isAfter(b) ? a : b;
    }

    private static Instant min(Instant a, Instant b) {
        return a.isBefore(b) ? a : b;
    }
}
