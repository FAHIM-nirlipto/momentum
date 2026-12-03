package com.momentum.notification.domain;

import com.momentum.common.persistence.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

@Getter
@Setter
@Entity
@Table(name = "NOTIFICATIONS")
public class Notification extends BaseEntity {

    @Column(name = "USER_ID", nullable = false, length = 36)
    private String userId;

    @Column(name = "NOTIF_TYPE", nullable = false, length = 30)
    private String type;

    @Column(name = "TITLE", nullable = false, length = 150)
    private String title;

    @Column(name = "BODY", length = 500)
    private String body;

    @Column(name = "LINK", length = 300)
    private String link;

    @Column(name = "DEDUPE_KEY", length = 120)
    private String dedupeKey;

    @Column(name = "READ_AT")
    private Instant readAt;

    @Column(name = "DISMISSED_AT")
    private Instant dismissedAt;

    @Column(name = "SNOOZED_UNTIL")
    private Instant snoozedUntil;

    @Column(name = "CREATED_AT", nullable = false)
    private Instant createdAt;
}