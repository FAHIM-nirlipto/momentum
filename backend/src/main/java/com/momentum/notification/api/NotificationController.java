package com.momentum.notification.api;

import com.momentum.common.ApiResponse;
import com.momentum.notification.api.NotificationDtos.NotificationDto;
import com.momentum.notification.api.NotificationDtos.PauseRequest;
import com.momentum.notification.api.NotificationDtos.PushConfigDto;
import com.momentum.notification.api.NotificationDtos.PushSubscriptionRequest;
import com.momentum.notification.api.NotificationDtos.SnoozeRequest;
import com.momentum.notification.service.NotificationService;
import com.momentum.security.CurrentUser;
import com.momentum.user.api.SettingsDtos.NotificationPrefsDto;
import com.momentum.user.service.SettingsService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {

    private final NotificationService notifications;
    private final SettingsService settings;

    public NotificationController(NotificationService notifications, SettingsService settings) {
        this.notifications = notifications;
        this.settings = settings;
    }

    @GetMapping
    public ApiResponse<List<NotificationDto>> list(@RequestParam(defaultValue = "false") boolean unreadOnly,
                                                   @RequestParam(defaultValue = "50") int limit) {
        return ApiResponse.of(notifications.list(CurrentUser.requireId(), unreadOnly, limit));
    }

    @GetMapping("/unread-count")
    public ApiResponse<Map<String, Long>> unread() {
        return ApiResponse.of(Map.of("count", notifications.unread(CurrentUser.requireId())));
    }

    @PostMapping("/{id}/read")
    public ResponseEntity<Void> read(@PathVariable String id) {
        notifications.markRead(CurrentUser.requireId(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/read-all")
    public ApiResponse<Map<String, Integer>> readAll() {
        return ApiResponse.of(Map.of("updated", notifications.markAllRead(CurrentUser.requireId())));
    }

    @PostMapping("/{id}/dismiss")
    public ResponseEntity<Void> dismiss(@PathVariable String id) {
        notifications.dismiss(CurrentUser.requireId(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/snooze")
    public ResponseEntity<Void> snooze(@PathVariable String id, @Valid @RequestBody SnoozeRequest req) {
        notifications.snooze(CurrentUser.requireId(), id, req.minutes());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/preferences")
    public ApiResponse<NotificationPrefsDto> prefs() {
        return ApiResponse.of(settings.prefs(CurrentUser.requireId()));
    }

    @PutMapping("/preferences")
    public ApiResponse<NotificationPrefsDto> updatePrefs(@Valid @RequestBody NotificationPrefsDto req) {
        return ApiResponse.of(settings.updatePrefs(CurrentUser.requireId(), req));
    }

    /** Snooze ALL scheduled reminders for a while (0 = resume now). */
    @PostMapping("/pause")
    public ApiResponse<NotificationPrefsDto> pause(@Valid @RequestBody PauseRequest req) {
        return ApiResponse.of(settings.pauseReminders(CurrentUser.requireId(), req.minutes()));
    }

    @GetMapping("/push-config")
    public ApiResponse<PushConfigDto> pushConfig() {
        return ApiResponse.of(notifications.pushConfig());
    }

    @PostMapping("/push-subscriptions")
    public ResponseEntity<Void> subscribe(@Valid @RequestBody PushSubscriptionRequest req, HttpServletRequest http) {
        notifications.subscribePush(CurrentUser.requireId(), req, http.getHeader(HttpHeaders.USER_AGENT));
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/push-subscriptions")
    public ResponseEntity<Void> unsubscribe(@RequestParam String endpoint) {
        notifications.unsubscribePush(CurrentUser.requireId(), endpoint);
        return ResponseEntity.noContent().build();
    }
}
