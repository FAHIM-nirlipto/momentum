package com.momentum.notification.service;

import com.momentum.common.Db;
import com.momentum.common.TimeMath;
import com.momentum.focus.FocusService;
import com.momentum.notification.domain.NotificationPreference;
import com.momentum.notification.repository.NotificationPreferenceRepository;
import com.momentum.user.domain.UserSettings;
import com.momentum.user.service.SettingsService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

/**
 * Server-side reminders. Each has a per-day dedupe key, fires inside a short window after its local time, respects
 * categories, quiet hours, pause and the daily cap, is NEVER sent during a running focus session, and is skipped when
 * the thing is already done. Wording is gentle. Reminders exist to help the user act - not to bring them back to the app.
 */
@Slf4j
@Component
@ConditionalOnProperty(prefix = "app.scheduler", name = "enabled", havingValue = "true", matchIfMissing = true)
public class ReminderEngine {

    static final int WINDOW_MIN = 15;

    private final NotificationPreferenceRepository prefs;
    private final NotificationService notifications;
    private final SettingsService settings;
    private final FocusService focus;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    public ReminderEngine(NotificationPreferenceRepository prefs, NotificationService notifications, SettingsService settings,
                          FocusService focus, JdbcTemplate jdbc, Clock clock) {
        this.prefs = prefs;
        this.notifications = notifications;
        this.settings = settings;
        this.focus = focus;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${app.scheduler.reminder-interval-ms:60000}", initialDelay = 30_000)
    public void run() {
        Instant now = clock.instant();
        for (NotificationPreference p : prefs.findAll()) {
            try {
                runFor(p, now);
            } catch (RuntimeException e) {
                log.warn("Reminders for {} failed: {}", p.getUserId(), e.getMessage());
            }
        }
    }

    /** Evaluates every reminder for one user at {@code now}; returns how many new reminders were created. */
    public int runFor(NotificationPreference p, Instant now) {
        String uid = p.getUserId();
        if (p.getMaxPerDay() == 0 || notifications.inQuietHours(p, uid, now) || focus.hasLiveSession(uid)) {
            return 0;
        }
        UserSettings s = settings.entity(uid);
        ZoneId zone = s.zone();
        LocalDate today = TimeMath.localDate(now, zone);
        int minute = TimeMath.minuteOfDay(now, zone);
        Instant dayStart = today.atStartOfDay(zone).toInstant();
        long sentToday = Db.count(jdbc, "SELECT count(*) FROM notifications WHERE user_id = ? AND created_at >= ? AND notif_type <> 'ACHIEVEMENT'",
                uid, dayStart);
        int budget = (int) Math.max(0, p.getMaxPerDay() - sentToday);
        int sent = 0;

        if (budget > sent && due(minute, p.getPlanMinute())
                && Db.count(jdbc, "SELECT count(*) FROM daily_plans WHERE user_id = ? AND plan_date = ? AND committed_at IS NOT NULL", uid, today) == 0) {
            sent += send(p, "PLAN", "Plan your day", "Choose one most important outcome for today - it takes three minutes.", "/planner",
                    key("plan", uid, today, null));
        }
        // planned focus / task / learning blocks starting now (hourly check-in covers every other block too)
        for (Map<String, Object> b : Db.list(jdbc, """
                SELECT id, label, kind, start_minute AS s FROM time_blocks WHERE user_id = ? AND block_date = ? AND status = 'PLANNED'
                  AND start_minute BETWEEN ? AND ?""", uid, today, Math.max(0, minute - WINDOW_MIN + 1), minute)) {
            if (budget <= sent) {
                break;
            }
            String kind = (String) b.get("kind");
            boolean work = List.of("FOCUS", "TASK", "LEARNING").contains(kind);
            if (work && p.isFocusReminder()) {
                sent += send(p, "FOCUS", "Time for: " + b.get("label"), "Your planned block is starting. Ready when you are.", "/focus",
                        key("block", uid, today, (String) b.get("id")));
            } else if (p.isHourlyCheckin() && !List.of("BREAK", "REST", "UNAVAILABLE").contains(kind)) {
                sent += send(p, "HOURLY", "What matters most this hour?", "Planned: " + b.get("label") + ". Start, move or skip it.", "/planner",
                        key("hourly", uid, today, (String) b.get("id")));
            }
        }
        if (p.isHabitReminder()) {
            for (Map<String, Object> h : Db.list(jdbc, """
                    SELECT h.id, h.title, h.minimum_action AS min, h.preferred_minute AS m FROM habits h
                    WHERE h.user_id = ? AND h.status = 'ACTIVE' AND h.kind = 'BUILD' AND h.reminder_enabled AND h.preferred_minute IS NOT NULL
                      AND NOT EXISTS (SELECT 1 FROM habit_logs l WHERE l.habit_id = h.id AND l.log_date = ?)""", uid, today)) {
                if (budget <= sent) {
                    break;
                }
                if (due(minute, Db.intVal(h.get("m")))) {
                    sent += send(p, "HABIT", (String) h.get("title"), h.get("min") != null ? "Even the small version counts: " + h.get("min")
                            : "A good moment for it.", "/habits", key("habit", uid, today, (String) h.get("id")));
                }
            }
        }
        if (budget > sent && due(minute, p.getLearningMinute())
                && Db.count(jdbc, "SELECT count(*) FROM learning_paths WHERE user_id = ? AND status = 'ACTIVE'", uid) > 0
                && Db.count(jdbc, "SELECT count(*) FROM learning_sessions WHERE user_id = ? AND local_date = ?", uid, today) == 0) {
            sent += send(p, "LEARNING", "Learning session", "Your next learning step is ready - even 20 minutes of practice helps.", "/academy",
                    key("learning", uid, today, null));
        }
        if (budget > sent && due(minute, p.getReviewMinute())
                && Db.count(jdbc, "SELECT count(*) FROM journal_entries WHERE user_id = ? AND entry_date = ? AND kind = 'DAILY_REVIEW'", uid, today) == 0) {
            sent += send(p, "REVIEW", "Evening review", "A three-minute look back - and tomorrow's plan drafts itself.", "/review/daily",
                    key("review", uid, today, null));
        }
        if (budget > sent && today.getDayOfWeek().getValue() == p.getWeeklyDay() && due(minute, p.getWeeklyMinute())) {
            LocalDate monday = today.minusDays(today.getDayOfWeek().getValue() - 1L);
            if (Db.count(jdbc, "SELECT count(*) FROM weekly_reviews WHERE user_id = ? AND week_start = ?", uid, monday) == 0) {
                sent += send(p, "WEEKLY", "Weekly review", "Fifteen minutes to see the week clearly and choose next week's focus.", "/review/weekly",
                        key("weekly", uid, today, null));
            }
        }
        return sent;
    }

    private int send(NotificationPreference p, String type, String title, String body, String link, String dedupe) {
        if (!NotificationService.enabled(p, type)) {
            return 0;
        }
        return notifications.remind(new NotificationService.Draft(p.getUserId(), type, title, body, link, dedupe), p.isBrowserPush()) ? 1 : 0;
    }

    static boolean due(int nowMinute, int targetMinute) {
        return targetMinute >= 0 && nowMinute >= targetMinute && nowMinute < targetMinute + WINDOW_MIN;
    }

    private static String key(String kind, String uid, LocalDate day, String extra) {
        return kind + ":" + uid + ":" + day + (extra == null ? "" : ":" + extra);
    }
}
