package com.momentum.notification.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.momentum.common.error.ApiException;
import com.momentum.config.AppProperties;
import com.momentum.identity.service.TokenHasher;
import com.momentum.notification.api.NotificationDtos.NotificationDto;
import com.momentum.notification.api.NotificationDtos.PushConfigDto;
import com.momentum.notification.api.NotificationDtos.PushSubscriptionRequest;
import com.momentum.notification.domain.Notification;
import com.momentum.notification.domain.NotificationDeliveryLog;
import com.momentum.notification.domain.NotificationPreference;
import com.momentum.notification.domain.PushSubscription;
import com.momentum.notification.push.PushSender;
import com.momentum.notification.repository.NotificationDeliveryLogRepository;
import com.momentum.notification.repository.NotificationRepository;
import com.momentum.notification.repository.PushSubscriptionRepository;
import com.momentum.common.TimeMath;
import com.momentum.user.service.SettingsService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Creates and delivers reminders. Every scheduled reminder carries a DEDUPE_KEY (unique constraint) so it is created
 * at most once no matter how often or on how many nodes the scheduler runs. Delivery: the row itself is the in-app
 * notification (the web app polls for it); when the user enabled browser push and VAPID keys are configured, it is
 * also sent as a Web Push message. Every attempt is written to NOTIFICATION_DELIVERY_LOGS.
 */
@Slf4j
@Service
public class NotificationService {

    private final NotificationRepository repo;
    private final NotificationDeliveryLogRepository deliveryLogs;
    private final PushSubscriptionRepository subscriptions;
    private final PushSender push;
    private final SettingsService settings;
    private final AppProperties props;
    private final ObjectMapper mapper;
    private final TransactionTemplate requiresNew;
    private final Clock clock;

    public NotificationService(NotificationRepository repo, NotificationDeliveryLogRepository deliveryLogs,
                               PushSubscriptionRepository subscriptions, PushSender push, SettingsService settings,
                               AppProperties props, ObjectMapper mapper, PlatformTransactionManager txManager, Clock clock) {
        this.repo = repo;
        this.deliveryLogs = deliveryLogs;
        this.subscriptions = subscriptions;
        this.push = push;
        this.settings = settings;
        this.props = props;
        this.mapper = mapper;
        this.requiresNew = new TransactionTemplate(txManager);
        this.requiresNew.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.clock = clock;
    }

    public record Draft(String userId, String type, String title, String body, String link, String dedupeKey) {
    }

    /**
     * Creates a reminder in its OWN transaction (a duplicate from a concurrent run is swallowed) and then delivers
     * it. Callers have already checked preferences and quiet hours. Returns true when a new reminder was created.
     */
    public boolean remind(Draft d, boolean browserPush) {
        if (d.dedupeKey() != null && repo.existsByDedupeKey(d.dedupeKey())) {
            return false;
        }
        Notification created;
        try {
            created = requiresNew.execute(s -> {
                Notification n = save(d);
                log(n, "IN_APP", "SENT", null);
                return n;
            });
        } catch (DataIntegrityViolationException e) {
            return false;
        }
        if (created != null) {
            deliverPush(created, browserPush);
        }
        return created != null;
    }

    private Notification save(Draft d) {
        Notification n = new Notification();
        n.setUserId(d.userId());
        n.setType(d.type());
        n.setTitle(truncate(d.title(), 150));
        n.setBody(truncate(d.body(), 500));
        n.setLink(d.link());
        n.setDedupeKey(d.dedupeKey());
        n.setCreatedAt(clock.instant());
        repo.saveAndFlush(n);
        return n;
    }

    /** Sends to every subscription of the user, outside any DB transaction (network I/O). */
    private void deliverPush(Notification n, boolean browserPush) {
        if (!browserPush) {
            return;
        }
        List<PushSubscription> subs = subscriptions.findByUserId(n.getUserId());
        if (subs.isEmpty()) {
            return;
        }
        if (!push.enabled()) {
            requiresNew.executeWithoutResult(s -> log(n, "WEB_PUSH", "SKIPPED", "web push is not configured on the server"));
            return;
        }
        String payload = payload(n);
        for (PushSubscription sub : subs) {
            PushSender.Outcome outcome = push.send(sub, payload);
            requiresNew.executeWithoutResult(s -> {
                switch (outcome) {
                    case SENT -> {
                        subscriptions.findById(sub.getId()).ifPresent(x -> x.setLastSuccessAt(clock.instant()));
                        log(n, "WEB_PUSH", "SENT", null);
                    }
                    case GONE -> {
                        subscriptions.findById(sub.getId()).ifPresent(subscriptions::delete);
                        log(n, "WEB_PUSH", "FAILED", "subscription expired; removed");
                    }
                    default -> log(n, "WEB_PUSH", "FAILED", outcome.name().toLowerCase());
                }
            });
        }
    }

    private String payload(Notification n) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", n.getId());
        m.put("type", n.getType());
        m.put("title", n.getTitle());
        m.put("body", n.getBody());
        m.put("link", n.getLink());
        try {
            return mapper.writeValueAsString(m);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private void log(Notification n, String channel, String outcome, String detail) {
        NotificationDeliveryLog l = new NotificationDeliveryLog();
        l.setNotificationId(n.getId());
        l.setChannel(channel);
        l.setOutcome(outcome);
        l.setDetail(detail);
        l.setCreatedAt(clock.instant());
        deliveryLogs.save(l);
    }

    public static boolean enabled(NotificationPreference p, String type) {
        return switch (type) {
            case "PLAN" -> p.isPlanReminder();
            case "FOCUS" -> p.isFocusReminder();
            case "HABIT" -> p.isHabitReminder();
            case "LEARNING" -> p.isLearningReminder();
            case "REVIEW" -> p.isReviewReminder();
            case "WEEKLY" -> p.isWeeklyReminder();
            case "HOURLY" -> p.isHourlyCheckin();
            default -> true;
        };
    }

    /** True while reminders are paused or the local time is inside the (possibly midnight-wrapping) quiet window. */
    public boolean inQuietHours(NotificationPreference p, String userId, Instant now) {
        if (p.getRemindersPausedUntil() != null && p.getRemindersPausedUntil().isAfter(now)) {
            return true;
        }
        if (!p.isQuietEnabled()) {
            return false;
        }
        int minute = TimeMath.minuteOfDay(now, settings.zone(userId));
        return TimeMath.inWindow(minute, p.getQuietStartMinute(), p.getQuietEndMinute());
    }

    @Transactional(readOnly = true)
    public List<NotificationDto> list(String userId, boolean unreadOnly, int limit) {
        return repo.visible(userId, clock.instant(), unreadOnly, PageRequest.of(0, Math.min(Math.max(limit, 1), 100))).stream()
                .map(NotificationService::toDto).toList();
    }

    @Transactional(readOnly = true)
    public long unread(String userId) {
        return repo.unread(userId, clock.instant());
    }

    @Transactional
    public void markRead(String userId, String id) {
        Notification n = repo.findByIdAndUserId(id, userId).orElseThrow(() -> ApiException.notFound("Notification"));
        if (n.getReadAt() == null) {
            n.setReadAt(clock.instant());
        }
    }

    @Transactional
    public int markAllRead(String userId) {
        return repo.markAllRead(userId, clock.instant());
    }

    /** Dismissed reminders never come back (the dedupe key stays taken). */
    @Transactional
    public void dismiss(String userId, String id) {
        Notification n = repo.findByIdAndUserId(id, userId).orElseThrow(() -> ApiException.notFound("Notification"));
        n.setDismissedAt(clock.instant());
        if (n.getReadAt() == null) {
            n.setReadAt(clock.instant());
        }
    }

    /** Hides the notification until {@code minutes} from now, then it reappears as unread. */
    @Transactional
    public void snooze(String userId, String id, int minutes) {
        Notification n = repo.findByIdAndUserId(id, userId).orElseThrow(() -> ApiException.notFound("Notification"));
        n.setSnoozedUntil(clock.instant().plusSeconds(minutes * 60L));
        n.setReadAt(null);
    }

    public PushConfigDto pushConfig() {
        return new PushConfigDto(push.enabled(), push.enabled() ? props.getPush().getVapidPublicKey().trim() : null);
    }

    @Transactional
    public void subscribePush(String userId, PushSubscriptionRequest req, String userAgent) {
        String hash = TokenHasher.sha256(req.endpoint());
        PushSubscription s = subscriptions.findByEndpointHash(hash).orElseGet(PushSubscription::new);
        s.setUserId(userId); // a browser re-subscribing under another account moves to that account
        s.setEndpoint(req.endpoint());
        s.setEndpointHash(hash);
        s.setP256dh(req.p256dh());
        s.setAuthKey(req.auth());
        s.setUserAgent(userAgent == null ? null : truncate(userAgent, 255));
        if (s.getCreatedAt() == null) {
            s.setCreatedAt(clock.instant());
        }
        subscriptions.save(s);
    }

    @Transactional
    public void unsubscribePush(String userId, String endpoint) {
        subscriptions.findByEndpointHash(TokenHasher.sha256(endpoint)).filter(s -> s.getUserId().equals(userId))
                .ifPresent(subscriptions::delete);
    }

    public static NotificationDto toDto(Notification n) {
        return new NotificationDto(n.getId(), n.getType(), n.getTitle(), n.getBody(), n.getLink(), n.getReadAt() != null,
                n.getCreatedAt());
    }

    private static String truncate(String s, int max) {
        return s == null ? null : s.length() > max ? s.substring(0, max - 1) + "\u2026" : s;
    }
}
