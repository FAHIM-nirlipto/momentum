package com.momentum.identity.domain;

import com.momentum.common.persistence.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/** Refresh-token session. Only the SHA-256 hash of the token is stored. Rotations share a FAMILY_ID. */
@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "USER_SESSIONS")
public class UserSession extends BaseEntity {

    @Column(name = "USER_ID", nullable = false, length = 36)
    private String userId;

    @Column(name = "FAMILY_ID", nullable = false, length = 36)
    private String familyId;

    @Column(name = "TOKEN_HASH", nullable = false, length = 64)
    private String tokenHash;

    @Column(name = "REVOKED", nullable = false)
    private boolean revoked;

    @Column(name = "REVOKED_REASON", length = 40)
    private String revokedReason;

    @Column(name = "REPLACED_BY_ID", length = 36)
    private String replacedById;

    @Column(name = "USER_AGENT", length = 255)
    private String userAgent;

    @Column(name = "IP_ADDRESS", length = 64)
    private String ipAddress;

    @Column(name = "CREATED_AT", nullable = false)
    private Instant createdAt;

    @Column(name = "LAST_USED_AT")
    private Instant lastUsedAt;

    @Column(name = "EXPIRES_AT", nullable = false)
    private Instant expiresAt;
}
