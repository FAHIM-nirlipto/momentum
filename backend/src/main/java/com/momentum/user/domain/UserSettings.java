package com.momentum.user.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.time.ZoneId;

/**
 * Personal preferences: routine, focus defaults, coaching style and the opt-in switches for every kind of tracking.
 * Minutes are minutes after local midnight in {@link #timezone}.
 */
@Getter
@Setter
@Entity
@Table(name = "user_settings")
public class UserSettings {

    @Id
    @Column(name = "user_id", length = 36)
    private String userId;

    @Column(name = "timezone", nullable = false, length = 64)
    private String timezone = "UTC";
    @Column(name = "theme", nullable = false, length = 10)
    private String theme = "system";
    /** SIMPLE (beginner dashboard) or ADVANCED (more widgets and numbers). */
    @Column(name = "dashboard_mode", nullable = false, length = 10)
    private String dashboardMode = "SIMPLE";
    /** GENTLE, DIRECT or ANALYTICAL - only changes the coach's wording, never the facts it reports. */
    @Column(name = "coaching_style", nullable = false, length = 12)
    private String coachingStyle = "GENTLE";

    @Column(name = "wake_minute", nullable = false)
    private int wakeMinute = 7 * 60;
    @Column(name = "sleep_minute", nullable = false)
    private int sleepMinute = 23 * 60;
    @Column(name = "work_start_minute", nullable = false)
    private int workStartMinute = 9 * 60;
    @Column(name = "work_end_minute", nullable = false)
    private int workEndMinute = 17 * 60;
    /** Time per day the user says they can give to growth (learning, habits, deep work on personal goals). */
    @Column(name = "daily_growth_minutes", nullable = false)
    private int dailyGrowthMinutes = 60;

    @Column(name = "default_focus_minutes", nullable = false)
    private int defaultFocusMinutes = 25;
    @Column(name = "default_break_minutes", nullable = false)
    private int defaultBreakMinutes = 5;
    @Column(name = "focus_sound", nullable = false, length = 20)
    private String focusSound = "NONE";

    @Column(name = "track_distractions", nullable = false)
    private boolean trackDistractions = true;
    /** Opt-in: the browser extension may report time on the user's own distraction-list sites. Off by default. */
    @Column(name = "extension_usage_tracking", nullable = false)
    private boolean extensionUsageTracking;
    @Column(name = "ai_enabled", nullable = false)
    private boolean aiEnabled = true;
    @Column(name = "ai_history_enabled", nullable = false)
    private boolean aiHistoryEnabled = true;
    /** Days to keep coach conversations; 0 = keep until the user deletes them. */
    @Column(name = "ai_retention_days", nullable = false)
    private int aiRetentionDays = 90;
    @Column(name = "gamification_enabled", nullable = false)
    private boolean gamificationEnabled = true;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public ZoneId zone() {
        try {
            return ZoneId.of(timezone);
        } catch (RuntimeException e) {
            return ZoneId.of("UTC");
        }
    }
}
