package com.momentum.notification.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/**
 * User-controlled reminder switches, local times (minutes after local midnight), a daily cap and quiet hours (may wrap
 * midnight). Every category can be turned off. Reminders exist to help, never to drive engagement.
 */
@Getter
@Setter
@Entity
@Table(name = "notification_preferences")
public class NotificationPreference {

    @Id
    @Column(name = "user_id", length = 36)
    private String userId;

    @Column(name = "plan_reminder", nullable = false)
    private boolean planReminder = true;
    @Column(name = "plan_minute", nullable = false)
    private int planMinute = 8 * 60;
    /** "Your planned focus block starts now" (from time blocks of kind FOCUS/TASK/LEARNING). */
    @Column(name = "focus_reminder", nullable = false)
    private boolean focusReminder = true;
    /** Only for habits that have reminder_enabled and a preferred time. */
    @Column(name = "habit_reminder", nullable = false)
    private boolean habitReminder = true;
    @Column(name = "learning_reminder", nullable = false)
    private boolean learningReminder;
    @Column(name = "learning_minute", nullable = false)
    private int learningMinute = 20 * 60;
    @Column(name = "review_reminder", nullable = false)
    private boolean reviewReminder = true;
    @Column(name = "review_minute", nullable = false)
    private int reviewMinute = 21 * 60 + 30;
    @Column(name = "weekly_reminder", nullable = false)
    private boolean weeklyReminder = true;
    /** ISO day of week (1 = Monday .. 7 = Sunday). */
    @Column(name = "weekly_day", nullable = false)
    private int weeklyDay = 7;
    @Column(name = "weekly_minute", nullable = false)
    private int weeklyMinute = 19 * 60;
    /** Optional hourly accountability: a gentle "what matters most this hour?" at the start of planned blocks. */
    @Column(name = "hourly_checkin", nullable = false)
    private boolean hourlyCheckin;
    /** Hard cap on reminders per local day (0 = in-app reminders off entirely). */
    @Column(name = "max_per_day", nullable = false)
    private int maxPerDay = 6;

    @Column(name = "browser_push", nullable = false)
    private boolean browserPush;
    @Column(name = "quiet_enabled", nullable = false)
    private boolean quietEnabled = true;
    @Column(name = "quiet_start_minute", nullable = false)
    private int quietStartMinute = 22 * 60 + 30;
    @Column(name = "quiet_end_minute", nullable = false)
    private int quietEndMinute = 7 * 60;
    @Column(name = "reminders_paused_until")
    private Instant remindersPausedUntil;
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
