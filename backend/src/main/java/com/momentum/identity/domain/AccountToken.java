package com.momentum.identity.domain;

import com.momentum.common.persistence.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** One-time token (password reset / email verification). Only the SHA-256 hash is stored. */
@Getter
@Setter
@Entity
@Table(name = "ACCOUNT_TOKENS")
public class AccountToken extends BaseEntity {

    public static final String PASSWORD_RESET = "PASSWORD_RESET";
    public static final String EMAIL_VERIFY = "EMAIL_VERIFY";

    @Column(name = "USER_ID", nullable = false, length = 36)
    private String userId;

    @Column(name = "PURPOSE", nullable = false, length = 20)
    private String purpose;

    @Column(name = "TOKEN_HASH", nullable = false, length = 64)
    private String tokenHash;

    @Column(name = "EXPIRES_AT", nullable = false)
    private Instant expiresAt;

    @Column(name = "USED_AT")
    private Instant usedAt;

    @Column(name = "CREATED_AT", nullable = false)
    private Instant createdAt;
}