package com.momentum.common.audit;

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
@Table(name = "AUDIT_LOGS")
public class AuditLog extends BaseEntity {

    @Column(name = "ACTOR_ID", length = 36)
    private String actorId;

    @Column(name = "EVENT_KIND", nullable = false, length = 40)
    private String eventKind;

    @Column(name = "TARGET_TYPE", length = 30)
    private String targetType;

    @Column(name = "TARGET_ID", length = 36)
    private String targetId;

    @Column(name = "DETAILS", length = 1000)
    private String details;

    @Column(name = "CREATED_AT", nullable = false)
    private Instant createdAt;
}