package com.momentum.user.api;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class SettingsDtos {

    private SettingsDtos() {
    }

    public record SettingsDto(
            @NotBlank @Size(max = 64) String timezone,
            @NotBlank @Pattern(regexp = "system|light|dark") String theme,
            @NotBlank @Pattern(regexp = "SIMPLE|ADVANCED") String dashboardMode,
            @NotBlank @Pattern(regexp = "GENTLE|DIRECT|ANALYTICAL") String coachingStyle,
            @Min(0) @Max(1439) int wakeMinute,
            @Min(0) @Max(1439) int sleepMinute,
            @Min(0) @Max(1439) int workStartMinute,
            @Min(0) @Max(1439) int workEndMinute,
            @Min(0) @Max(720) int dailyGrowthMinutes,
            @Min(5) @Max(240) int defaultFocusMinutes,
            @Min(0) @Max(60) int defaultBreakMinutes,
            @NotBlank @Pattern(regexp = "NONE|RAIN|BROWN|WHITE") String focusSound,
            boolean trackDistractions,
            boolean extensionUsageTracking,
            boolean aiEnabled,
            boolean aiHistoryEnabled,
            @Min(0) @Max(3650) int aiRetentionDays,
            boolean gamificationEnabled) {
    }

    public record NotificationPrefsDto(
            boolean planReminder, @Min(0) @Max(1439) int planMinute,
            boolean focusReminder,
            boolean habitReminder,
            boolean learningReminder, @Min(0) @Max(1439) int learningMinute,
            boolean reviewReminder, @Min(0) @Max(1439) int reviewMinute,
            boolean weeklyReminder, @Min(1) @Max(7) int weeklyDay, @Min(0) @Max(1439) int weeklyMinute,
            boolean hourlyCheckin,
            @Min(0) @Max(30) int maxPerDay,
            boolean browserPush, boolean quietEnabled,
            @Min(0) @Max(1439) int quietStartMinute, @Min(0) @Max(1439) int quietEndMinute,
            Instant remindersPausedUntil) {
    }
}
