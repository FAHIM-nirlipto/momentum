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
@Table(name = "NOTIFICATION_DELIVERY_LOGS")
public class NotificationDeliveryLog extends BaseEntity {

    @Column(name = "NOTIFICATION_ID", nullable = false, length = 36)
    private String notificationId;

    @Column(name = "CHANNEL", nullable = false, length = 20)
    private String channel;

    @Column(name = "OUTCOME", nullable = false, length = 20)
    private String outcome;

    @Column(name = "DETAIL", length = 300)
    private String detail;

    @Column(name = "CREATED_AT", nullable = false)
    private Instant createdAt;
}