package com.momentum.notification.domain;

import com.momentum.common.persistence.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** A browser's Web Push subscription (from PushManager.subscribe). */
@Getter
@Setter
@Entity
@Table(name = "PUSH_SUBSCRIPTIONS")
public class PushSubscription extends BaseEntity {

    @Column(name = "USER_ID", nullable = false, length = 36)
    private String userId;

    @Column(name = "ENDPOINT", nullable = false, length = 1000)
    private String endpoint;

    @Column(name = "ENDPOINT_HASH", nullable = false, length = 64)
    private String endpointHash;

    @Column(name = "P256DH", nullable = false, length = 200)
    private String p256dh;

    @Column(name = "AUTH_KEY", nullable = false, length = 100)
    private String authKey;

    @Column(name = "USER_AGENT", length = 255)
    private String userAgent;

    @Column(name = "CREATED_AT", nullable = false)
    private Instant createdAt;

    @Column(name = "LAST_SUCCESS_AT")
    private Instant lastSuccessAt;
}
