package com.momentum.distraction;

import com.momentum.common.Db;
import com.momentum.common.Ids;
import com.momentum.common.TimeMath;
import com.momentum.common.audit.AuditService;
import com.momentum.common.error.ApiException;
import com.momentum.distraction.DistractionDtos.ItemRequest;
import com.momentum.distraction.DistractionDtos.OverrideRequest;
import com.momentum.distraction.DistractionDtos.ScheduleRequest;
import com.momentum.distraction.DistractionDtos.UsageReport;
import com.momentum.focus.FocusService;
import com.momentum.identity.service.TokenHasher;
import com.momentum.user.domain.UserSettings;
import com.momentum.user.service.SettingsService;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * The user's personal distraction list, focus schedules, emergency overrides, distraction analytics and the
 * browser-extension contract. Websites can only be blocked by the extension; apps and activities are
 * awareness-only until a native integration exists (we never pretend otherwise).
 */
@Service
public class DistractionService {

    private static final Pattern DOMAIN = Pattern.compile("^(\\*\\.)?[a-z0-9-]+(\\.[a-z0-9-]+)+$");

    private final JdbcTemplate jdbc;
    private final SettingsService settings;
    private final FocusService focus;
    private final AuditService audit;
    private final Clock clock;

    public DistractionService(JdbcTemplate jdbc, SettingsService settings, FocusService focus, AuditService audit, Clock clock) {
        this.jdbc = jdbc;
        this.settings = settings;
        this.focus = focus;
        this.audit = audit;
        this.clock = clock;
    }

    /** "https://www.YouTube.com/watch?v=1" -> "youtube.com". Non-website patterns are just trimmed. */
    public static String normalizePattern(String kind, String raw) {
        String p = raw.trim();
        if (!"WEBSITE".equals(kind)) {
            return p;
        }
        p = p.toLowerCase(Locale.ROOT).replaceFirst("^[a-z]+://", "").replaceFirst("^www\\.", "");
        int cut = p.indexOf('/');
        if (cut >= 0) {
            p = p.substring(0, cut);
        }
        int port = p.indexOf(':');
        if (port >= 0) {
            p = p.substring(0, port);
        }
        if (!DOMAIN.matcher(p).matches()) {
            throw ApiException.validation("pattern", "must be a website domain such as youtube.com");
        }
        return p;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> categories() {
        return Db.list(jdbc, "SELECT code, label, source FROM distraction_categories ORDER BY sort_order");
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> items(String userId) {
        return Db.list(jdbc, """
                SELECT id, kind, pattern, label, rule, daily_limit_minutes AS "dailyLimitMinutes", allow_in_breaks AS "allowInBreaks",
                       enabled, created_at AS "createdAt",
                       CASE WHEN kind = 'WEBSITE' THEN 'EXTENSION' ELSE 'AWARENESS_ONLY' END AS enforcement
                FROM distraction_items WHERE user_id = ? ORDER BY kind, pattern""", userId);
    }

    @Transactional
    public List<Map<String, Object>> saveItem(String userId, String id, ItemRequest r) {
        if ("LIMIT".equals(r.rule()) && r.dailyLimitMinutes() == null) {
            throw ApiException.validation("dailyLimitMinutes", "is required for a daily limit");
        }
        String pattern = normalizePattern(r.kind(), r.pattern());
        try {
            if (id == null) {
                Db.update(jdbc, """
                        INSERT INTO distraction_items (id, user_id, kind, pattern, label, rule, daily_limit_minutes, allow_in_breaks, enabled, created_at)
                        VALUES (?,?,?,?,?,?,?,?,?,?)""", Ids.newId(), userId, r.kind(), pattern, Db.blankToNull(r.label()), r.rule(),
                        r.dailyLimitMinutes(), r.allowInBreaks(), r.enabled(), clock.instant());
            } else {
                Db.requireOwned(jdbc, "distraction_items", id, userId, "Item");
                Db.update(jdbc, """
                        UPDATE distraction_items SET kind=?, pattern=?, label=?, rule=?, daily_limit_minutes=?, allow_in_breaks=?, enabled=?
                        WHERE id=? AND user_id=?""", r.kind(), pattern, Db.blankToNull(r.label()), r.rule(), r.dailyLimitMinutes(),
                        r.allowInBreaks(), r.enabled(), id, userId);
            }
        } catch (DuplicateKeyException e) {
            throw ApiException.validation("pattern", "is already on your list");
        }
        return items(userId);
    }

    @Transactional
    public List<Map<String, Object>> deleteItem(String userId, String id) {
        Db.requireOwned(jdbc, "distraction_items", id, userId, "Item");
        Db.update(jdbc, "DELETE FROM distraction_items WHERE id = ? AND user_id = ?", id, userId);
        return items(userId);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> schedules(String userId) {
        return Db.list(jdbc, """
                SELECT id, label, days_mask AS "daysMask", start_minute AS "startMinute", end_minute AS "endMinute", strict, enabled
                FROM focus_schedules WHERE user_id = ? ORDER BY start_minute""", userId);
    }

    @Transactional
    public List<Map<String, Object>> saveSchedule(String userId, String id, ScheduleRequest r) {
        if (r.startMinute() == r.endMinute()) {
            throw ApiException.validation("endMinute", "must differ from the start");
        }
        if (id == null) {
            Db.update(jdbc, """
                    INSERT INTO focus_schedules (id, user_id, label, days_mask, start_minute, end_minute, strict, enabled, created_at)
                    VALUES (?,?,?,?,?,?,?,?,?)""", Ids.newId(), userId, r.label().trim(), r.daysMask(), r.startMinute(), r.endMinute(),
                    r.strict(), r.enabled(), clock.instant());
        } else {
            Db.requireOwned(jdbc, "focus_schedules", id, userId, "Schedule");
            Db.update(jdbc, "UPDATE focus_schedules SET label=?, days_mask=?, start_minute=?, end_minute=?, strict=?, enabled=? WHERE id=? AND user_id=?",
                    r.label().trim(), r.daysMask(), r.startMinute(), r.endMinute(), r.strict(), r.enabled(), id, userId);
        }
        return schedules(userId);
    }

    @Transactional
    public List<Map<String, Object>> deleteSchedule(String userId, String id) {
        Db.requireOwned(jdbc, "focus_schedules", id, userId, "Schedule");
        Db.update(jdbc, "DELETE FROM focus_schedules WHERE id = ? AND user_id = ?", id, userId);
        return schedules(userId);
    }

    /** True when local time is inside the schedule window on one of its days (windows may wrap midnight). */
    public static boolean scheduleActive(int daysMask, int start, int end, ZonedDateTime local) {
        int minute = local.getHour() * 60 + local.getMinute();
        int dow = local.getDayOfWeek().getValue() - 1; // 0 = Monday
        if (start < end) {
            return (daysMask & (1 << dow)) != 0 && minute >= start && minute < end;
        }
        if (minute >= start) {
            return (daysMask & (1 << dow)) != 0;
        }
        int prev = (dow + 6) % 7; // after midnight the window belongs to the previous day
        return minute < end && (daysMask & (1 << prev)) != 0;
    }

    /**
     * Emergency override: temporary access with a reason. A strict active schedule requires a real reason (10+ chars).
     * Every override is visible to the user later (no silent bypass).
     */
    @Transactional
    public Map<String, Object> override(String userId, OverrideRequest r) {
        String pattern = r.pattern().contains(".") ? normalizePattern("WEBSITE", r.pattern()) : r.pattern().trim();
        boolean strictNow = schedules(userId).stream().anyMatch(s -> Boolean.TRUE.equals(s.get("strict")) && Boolean.TRUE.equals(s.get("enabled"))
                && scheduleActive(Db.intVal(s.get("daysMask")), Db.intVal(s.get("startMinute")), Db.intVal(s.get("endMinute")),
                clock.instant().atZone(settings.zone(userId))));
        if (strictNow && r.reason().trim().length() < 10) {
            throw ApiException.validation("reason", "strict mode is on - please write a short real reason (10+ characters)");
        }
        Instant now = clock.instant();
        Db.update(jdbc, "INSERT INTO access_overrides (id, user_id, pattern, reason, minutes, created_at, expires_at) VALUES (?,?,?,?,?,?,?)",
                Ids.newId(), userId, pattern, r.reason().trim(), r.minutes(), now, now.plusSeconds(r.minutes() * 60L));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("pattern", pattern);
        out.put("expiresAt", now.plusSeconds(r.minutes() * 60L));
        return out;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> overrides(String userId, int days) {
        return Db.list(jdbc, """
                SELECT id, pattern, reason, minutes, created_at AS "createdAt", expires_at AS "expiresAt" FROM access_overrides
                WHERE user_id = ? AND created_at > ? ORDER BY created_at DESC LIMIT 100""", userId, clock.instant().minusSeconds(days * 86400L));
    }

    /** Distraction patterns: categories, internal vs external, acted-on rate, hours of day, minutes lost, usage. */
    @Transactional(readOnly = true)
    public Map<String, Object> stats(String userId, int days) {
        LocalDate to = settings.today(userId);
        LocalDate from = to.minusDays(days - 1L);
        Map<String, Object> out = new LinkedHashMap<>(Db.one(jdbc, """
                SELECT count(*) AS total, count(*) FILTER (WHERE trigger_source = 'INTERNAL') AS internal,
                       count(*) FILTER (WHERE trigger_source = 'EXTERNAL') AS external,
                       count(*) FILTER (WHERE acted_on) AS "actedOn", coalesce(sum(minutes_lost),0) AS "minutesLost",
                       count(*) FILTER (WHERE session_id IS NOT NULL) AS "duringFocus"
                FROM distraction_events WHERE user_id = ? AND local_date BETWEEN ? AND ?""", userId, from, to).orElseThrow());
        out.put("from", from);
        out.put("to", to);
        out.put("byCategory", Db.list(jdbc, """
                SELECT d.category, c.label, count(*) AS count, coalesce(sum(d.minutes_lost),0) AS "minutesLost",
                       count(*) FILTER (WHERE d.acted_on) AS "actedOn"
                FROM distraction_events d JOIN distraction_categories c ON c.code = d.category
                WHERE d.user_id = ? AND d.local_date BETWEEN ? AND ? GROUP BY d.category, c.label ORDER BY count(*) DESC""", userId, from, to));
        out.put("byHour", Db.list(jdbc, """
                SELECT local_minute / 60 AS hour, count(*) AS count FROM distraction_events
                WHERE user_id = ? AND local_date BETWEEN ? AND ? GROUP BY 1 ORDER BY 1""", userId, from, to));
        out.put("daily", Db.list(jdbc, """
                SELECT d::date AS date, count(e.id) AS count FROM generate_series(?::date, ?::date, interval '1 day') d
                LEFT JOIN distraction_events e ON e.local_date = d::date AND e.user_id = ? GROUP BY d ORDER BY d""", from, to, userId));
        out.put("recent", Db.list(jdbc, """
                SELECT d.id, d.category, c.label, d.trigger_source AS "triggerSource", d.acted_on AS "actedOn", d.minutes_lost AS "minutesLost",
                       d.note, d.source, d.session_id AS "sessionId", d.occurred_at AS "occurredAt"
                FROM distraction_events d JOIN distraction_categories c ON c.code = d.category
                WHERE d.user_id = ? ORDER BY d.occurred_at DESC LIMIT 30""", userId));
        out.put("siteUsage", Db.list(jdbc, """
                SELECT pattern, sum(seconds) / 60 AS minutes, sum(blocked_attempts) AS "blockedAttempts" FROM site_usage
                WHERE user_id = ? AND usage_date BETWEEN ? AND ? GROUP BY pattern ORDER BY 2 DESC""", userId, from, to));
        return out;
    }

    @Transactional
    public void deleteEvent(String userId, String id) {
        Db.requireOwned(jdbc, "distraction_events", id, userId, "Distraction");
        Db.update(jdbc, "DELETE FROM distraction_events WHERE id = ? AND user_id = ?", id, userId);
    }

    // ---------------------------------------------------------------- extension contract

    /** Everything the extension needs to decide what to block right now. No browsing data is sent to it or kept. */
    @Transactional
    public Map<String, Object> extensionConfig(String userId) {
        UserSettings s = settings.entity(userId);
        Instant now = clock.instant();
        Map<String, Object> live = focus.current(userId);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("serverNow", now);
        out.put("timezone", s.getTimezone());
        out.put("usageTracking", s.isExtensionUsageTracking());
        out.put("focus", live == null ? null : Map.of("id", live.get("id"), "intention", live.get("intention"),
                "status", live.get("status"), "endsAt", Optional.ofNullable(live.get("endsAt")).orElse("")));
        boolean onBreak = live != null && "PAUSED".equals(live.get("status"));
        out.put("onBreak", onBreak);
        out.put("sites", Db.list(jdbc, """
                SELECT pattern, label, rule, daily_limit_minutes AS "dailyLimitMinutes", allow_in_breaks AS "allowInBreaks"
                FROM distraction_items WHERE user_id = ? AND kind = 'WEBSITE' AND enabled ORDER BY pattern""", userId));
        out.put("schedules", schedules(userId).stream().filter(x -> Boolean.TRUE.equals(x.get("enabled"))).toList());
        out.put("scheduleActive", schedules(userId).stream().anyMatch(x -> Boolean.TRUE.equals(x.get("enabled"))
                && scheduleActive(Db.intVal(x.get("daysMask")), Db.intVal(x.get("startMinute")), Db.intVal(x.get("endMinute")),
                now.atZone(s.zone()))));
        out.put("overrides", Db.list(jdbc, "SELECT pattern, expires_at AS \"expiresAt\" FROM access_overrides WHERE user_id = ? AND expires_at > ?",
                userId, now));
        out.put("usageToday", Db.list(jdbc, "SELECT pattern, seconds FROM site_usage WHERE user_id = ? AND usage_date = ?",
                userId, TimeMath.localDate(now, s.zone())));
        return out;
    }

    @Transactional
    public void reportUsage(String userId, UsageReport r) {
        UserSettings s = settings.entity(userId);
        if (!s.isExtensionUsageTracking()) {
            throw ApiException.forbidden("Usage tracking is switched off in your privacy settings.");
        }
        String pattern = normalizePattern("WEBSITE", r.pattern());
        if (Db.count(jdbc, "SELECT count(*) FROM distraction_items WHERE user_id = ? AND kind = 'WEBSITE' AND pattern = ?", userId, pattern) == 0) {
            throw ApiException.validation("pattern", "only sites on your own distraction list are tracked");
        }
        LocalDate date = r.date() != null ? r.date() : TimeMath.localDate(clock.instant(), s.zone());
        Db.update(jdbc, """
                INSERT INTO site_usage (user_id, usage_date, pattern, seconds, blocked_attempts, updated_at) VALUES (?,?,?,?,?,?)
                ON CONFLICT (user_id, usage_date, pattern) DO UPDATE SET seconds = greatest(site_usage.seconds, EXCLUDED.seconds),
                    blocked_attempts = greatest(site_usage.blocked_attempts, EXCLUDED.blocked_attempts), updated_at = EXCLUDED.updated_at""",
                userId, date, pattern, r.seconds(), r.blockedAttempts(), clock.instant());
    }

    // ---------------------------------------------------------------- personal access tokens (extension)

    @Transactional(readOnly = true)
    public List<Map<String, Object>> tokens(String userId) {
        return Db.list(jdbc, """
                SELECT id, label, scope, created_at AS "createdAt", last_used_at AS "lastUsedAt" FROM api_tokens
                WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC""", userId);
    }

    /** Returns the raw token ONCE; only its SHA-256 is stored. */
    @Transactional
    public Map<String, Object> createToken(String userId, String label) {
        if (tokens(userId).size() >= 5) {
            throw ApiException.conflict("You already have 5 extension tokens. Revoke one first.");
        }
        String raw = "mx_" + TokenHasher.newToken();
        String id = Ids.newId();
        Db.update(jdbc, "INSERT INTO api_tokens (id, user_id, label, token_hash, scope, created_at) VALUES (?,?,?,?, 'EXTENSION', ?)",
                id, userId, label.trim(), TokenHasher.sha256(raw), clock.instant());
        audit.record(userId, "API_TOKEN_CREATED", "API_TOKEN", id, null);
        return Map.of("id", id, "token", raw, "label", label.trim());
    }

    @Transactional
    public void revokeToken(String userId, String id) {
        Db.requireOwned(jdbc, "api_tokens", id, userId, "Token");
        Db.update(jdbc, "UPDATE api_tokens SET revoked_at = ? WHERE id = ? AND user_id = ?", clock.instant(), id, userId);
        audit.record(userId, "API_TOKEN_REVOKED", "API_TOKEN", id, null);
    }
}
