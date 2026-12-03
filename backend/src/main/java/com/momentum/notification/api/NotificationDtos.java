package com.momentum.notification.api;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class NotificationDtos {

    private NotificationDtos() {
    }

    public record NotificationDto(String id, String type, String title, String body, String link, boolean read,
                                  Instant createdAt) {
    }

    public record SnoozeRequest(@Min(5) @Max(24 * 60) int minutes) {
    }

    /** minutes = 0 resumes reminders immediately. */
    public record PauseRequest(@Min(0) @Max(7 * 24 * 60) int minutes) {
    }

    public record PushSubscriptionRequest(@NotBlank @Size(max = 1000) @Pattern(regexp = "^https://.+") String endpoint,
                                          @NotBlank @Size(max = 200) String p256dh,
                                          @NotBlank @Size(max = 100) String auth) {
    }

    /** What the browser needs to subscribe: whether push is configured server-side and the public VAPID key. */
    public record PushConfigDto(boolean enabled, String vapidPublicKey) {
    }
}
