package com.momentum.user.service;

import com.momentum.common.error.ApiException;
import com.momentum.identity.service.UserProvisioningService;
import com.momentum.notification.domain.NotificationPreference;
import com.momentum.notification.repository.NotificationPreferenceRepository;
import com.momentum.user.api.SettingsDtos.NotificationPrefsDto;
import com.momentum.user.api.SettingsDtos.SettingsDto;
import com.momentum.user.domain.UserSettings;
import com.momentum.user.repository.UserSettingsRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;

@Service
public class SettingsService {

    private final UserSettingsRepository settings;
    private final NotificationPreferenceRepository prefs;
    private final Clock clock;

    public SettingsService(UserSettingsRepository settings, NotificationPreferenceRepository prefs, Clock clock) {
        this.settings = settings;
        this.prefs = prefs;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public UserSettings entity(String userId) {
        return settings.findById(userId).orElseThrow(() -> ApiException.notFound("Settings"));
    }

    /** The user's IANA zone; every "today" in the app is the user's local date, never the server's. */
    @Transactional(readOnly = true)
    public ZoneId zone(String userId) {
        return settings.findById(userId).map(UserSettings::zone).orElse(ZoneId.of("UTC"));
    }

    public LocalDate today(String userId) {
        return clock.instant().atZone(zone(userId)).toLocalDate();
    }

    @Transactional(readOnly = true)
    public SettingsDto get(String userId) {
        return toDto(entity(userId));
    }

    @Transactional
    public SettingsDto update(String userId, SettingsDto in) {
        String zone = UserProvisioningService.safeZone(in.timezone());
        if (!zone.equals(in.timezone().trim())) {
            throw ApiException.validation("timezone", "is not a valid IANA time zone");
        }
        UserSettings s = entity(userId);
        s.setTimezone(zone);
        s.setTheme(in.theme());
        s.setDashboardMode(in.dashboardMode());
        s.setCoachingStyle(in.coachingStyle());
        s.setWakeMinute(in.wakeMinute());
        s.setSleepMinute(in.sleepMinute());
        s.setWorkStartMinute(in.workStartMinute());
        s.setWorkEndMinute(in.workEndMinute());
        s.setDailyGrowthMinutes(in.dailyGrowthMinutes());
        s.setDefaultFocusMinutes(in.defaultFocusMinutes());
        s.setDefaultBreakMinutes(in.defaultBreakMinutes());
        s.setFocusSound(in.focusSound());
        s.setTrackDistractions(in.trackDistractions());
        s.setExtensionUsageTracking(in.extensionUsageTracking());
        s.setAiEnabled(in.aiEnabled());
        s.setAiHistoryEnabled(in.aiHistoryEnabled());
        s.setAiRetentionDays(in.aiRetentionDays());
        s.setGamificationEnabled(in.gamificationEnabled());
        s.setUpdatedAt(clock.instant());
        return toDto(s);
    }

    @Transactional(readOnly = true)
    public NotificationPrefsDto prefs(String userId) {
        return toDto(prefs.findById(userId).orElseThrow(() -> ApiException.notFound("Preferences")));
    }

    @Transactional
    public NotificationPrefsDto updatePrefs(String userId, NotificationPrefsDto in) {
        NotificationPreference p = prefs.findById(userId).orElseThrow(() -> ApiException.notFound("Preferences"));
        p.setPlanReminder(in.planReminder());
        p.setPlanMinute(in.planMinute());
        p.setFocusReminder(in.focusReminder());
        p.setHabitReminder(in.habitReminder());
        p.setLearningReminder(in.learningReminder());
        p.setLearningMinute(in.learningMinute());
        p.setReviewReminder(in.reviewReminder());
        p.setReviewMinute(in.reviewMinute());
        p.setWeeklyReminder(in.weeklyReminder());
        p.setWeeklyDay(in.weeklyDay());
        p.setWeeklyMinute(in.weeklyMinute());
        p.setHourlyCheckin(in.hourlyCheckin());
        p.setMaxPerDay(in.maxPerDay());
        p.setBrowserPush(in.browserPush());
        p.setQuietEnabled(in.quietEnabled());
        p.setQuietStartMinute(in.quietStartMinute());
        p.setQuietEndMinute(in.quietEndMinute());
        p.setRemindersPausedUntil(in.remindersPausedUntil());
        p.setUpdatedAt(clock.instant());
        return toDto(p);
    }

    /** Pauses every scheduled reminder for {@code minutes} (0 resumes immediately). */
    @Transactional
    public NotificationPrefsDto pauseReminders(String userId, int minutes) {
        NotificationPreference p = prefs.findById(userId).orElseThrow(() -> ApiException.notFound("Preferences"));
        p.setRemindersPausedUntil(minutes <= 0 ? null : clock.instant().plusSeconds(minutes * 60L));
        p.setUpdatedAt(clock.instant());
        return toDto(p);
    }

    public static SettingsDto toDto(UserSettings s) {
        return new SettingsDto(s.getTimezone(), s.getTheme(), s.getDashboardMode(), s.getCoachingStyle(), s.getWakeMinute(),
                s.getSleepMinute(), s.getWorkStartMinute(), s.getWorkEndMinute(), s.getDailyGrowthMinutes(),
                s.getDefaultFocusMinutes(), s.getDefaultBreakMinutes(), s.getFocusSound(), s.isTrackDistractions(),
                s.isExtensionUsageTracking(), s.isAiEnabled(), s.isAiHistoryEnabled(), s.getAiRetentionDays(),
                s.isGamificationEnabled());
    }

    public static NotificationPrefsDto toDto(NotificationPreference p) {
        return new NotificationPrefsDto(p.isPlanReminder(), p.getPlanMinute(), p.isFocusReminder(), p.isHabitReminder(),
                p.isLearningReminder(), p.getLearningMinute(), p.isReviewReminder(), p.getReviewMinute(),
                p.isWeeklyReminder(), p.getWeeklyDay(), p.getWeeklyMinute(), p.isHourlyCheckin(), p.getMaxPerDay(),
                p.isBrowserPush(), p.isQuietEnabled(), p.getQuietStartMinute(), p.getQuietEndMinute(),
                p.getRemindersPausedUntil());
    }
}
