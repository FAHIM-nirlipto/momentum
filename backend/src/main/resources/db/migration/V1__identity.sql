-- MOMENTUM V1: identity, sessions, profile, settings, onboarding, notifications, audit.
-- PostgreSQL 15+. User-owned ids are application-generated UUID strings (VARCHAR(36)).
-- Every user-owned table references USERS with ON DELETE CASCADE so "delete my account" is one statement.
-- *_minute columns are minutes after LOCAL midnight (0..1439) in the user's IANA time zone.

CREATE TABLE users (
    id                VARCHAR(36)  PRIMARY KEY,
    username          VARCHAR(20)  NOT NULL,
    email             VARCHAR(254) NOT NULL,
    email_normalized  VARCHAR(254) NOT NULL,
    password_hash     VARCHAR(100) NOT NULL,
    account_status    VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    status_reason     VARCHAR(500),
    email_verified    BOOLEAN      NOT NULL DEFAULT FALSE,
    onboarded         BOOLEAN      NOT NULL DEFAULT FALSE,
    last_login_at     TIMESTAMPTZ,
    created_at        TIMESTAMPTZ  NOT NULL,
    updated_at        TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uk_users_username UNIQUE (username),
    CONSTRAINT uk_users_email_norm UNIQUE (email_normalized),
    CONSTRAINT ck_users_status CHECK (account_status IN ('ACTIVE', 'SUSPENDED', 'DEACTIVATED'))
);

CREATE TABLE user_roles (
    user_id    VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role_name  VARCHAR(20) NOT NULL,
    PRIMARY KEY (user_id, role_name),
    CONSTRAINT ck_user_roles_role CHECK (role_name IN ('USER', 'ADMIN'))
);

-- Refresh-token sessions. Only the SHA-256 of the token is stored; family_id detects refresh-token reuse.
CREATE TABLE user_sessions (
    id              VARCHAR(36)  PRIMARY KEY,
    user_id         VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    family_id       VARCHAR(36)  NOT NULL,
    token_hash      VARCHAR(64)  NOT NULL UNIQUE,
    revoked         BOOLEAN      NOT NULL DEFAULT FALSE,
    revoked_reason  VARCHAR(40),
    replaced_by_id  VARCHAR(36),
    user_agent      VARCHAR(255),
    ip_address      VARCHAR(64),
    created_at      TIMESTAMPTZ  NOT NULL,
    last_used_at    TIMESTAMPTZ,
    expires_at      TIMESTAMPTZ  NOT NULL
);
CREATE INDEX ix_user_sessions_user ON user_sessions (user_id, revoked);
CREATE INDEX ix_user_sessions_family ON user_sessions (family_id);

CREATE TABLE account_tokens (
    id          VARCHAR(36) PRIMARY KEY,
    user_id     VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    purpose     VARCHAR(20) NOT NULL,
    token_hash  VARCHAR(64) NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    used_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL,
    CONSTRAINT ck_account_tokens_purpose CHECK (purpose IN ('PASSWORD_RESET', 'EMAIL_VERIFY'))
);
CREATE INDEX ix_account_tokens_user ON account_tokens (user_id, purpose);

CREATE TABLE user_profiles (
    user_id       VARCHAR(36) PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    display_name  VARCHAR(60) NOT NULL,
    bio           VARCHAR(500),
    avatar        VARCHAR(30) NOT NULL DEFAULT 'sprout',
    created_at    TIMESTAMPTZ NOT NULL,
    updated_at    TIMESTAMPTZ NOT NULL
);

-- Personal preferences and the opt-in switches for every kind of tracking.
CREATE TABLE user_settings (
    user_id                  VARCHAR(36)  PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    timezone                 VARCHAR(64)  NOT NULL DEFAULT 'UTC',
    theme                    VARCHAR(10)  NOT NULL DEFAULT 'system',
    dashboard_mode           VARCHAR(10)  NOT NULL DEFAULT 'SIMPLE',
    coaching_style           VARCHAR(12)  NOT NULL DEFAULT 'GENTLE',
    wake_minute              SMALLINT     NOT NULL DEFAULT 420,
    sleep_minute             SMALLINT     NOT NULL DEFAULT 1380,
    work_start_minute        SMALLINT     NOT NULL DEFAULT 540,
    work_end_minute          SMALLINT     NOT NULL DEFAULT 1020,
    daily_growth_minutes     SMALLINT     NOT NULL DEFAULT 60,
    default_focus_minutes    SMALLINT     NOT NULL DEFAULT 25,
    default_break_minutes    SMALLINT     NOT NULL DEFAULT 5,
    focus_sound              VARCHAR(20)  NOT NULL DEFAULT 'NONE',
    track_distractions       BOOLEAN      NOT NULL DEFAULT TRUE,
    extension_usage_tracking BOOLEAN      NOT NULL DEFAULT FALSE,
    ai_enabled               BOOLEAN      NOT NULL DEFAULT TRUE,
    ai_history_enabled       BOOLEAN      NOT NULL DEFAULT TRUE,
    ai_retention_days        SMALLINT     NOT NULL DEFAULT 90,
    gamification_enabled     BOOLEAN      NOT NULL DEFAULT TRUE,
    updated_at               TIMESTAMPTZ  NOT NULL,
    CONSTRAINT ck_settings_theme CHECK (theme IN ('system', 'light', 'dark')),
    CONSTRAINT ck_settings_mode CHECK (dashboard_mode IN ('SIMPLE', 'ADVANCED')),
    CONSTRAINT ck_settings_style CHECK (coaching_style IN ('GENTLE', 'DIRECT', 'ANALYTICAL')),
    CONSTRAINT ck_settings_minutes CHECK (wake_minute BETWEEN 0 AND 1439 AND sleep_minute BETWEEN 0 AND 1439
        AND work_start_minute BETWEEN 0 AND 1439 AND work_end_minute BETWEEN 0 AND 1439),
    CONSTRAINT ck_settings_growth CHECK (daily_growth_minutes BETWEEN 0 AND 720),
    CONSTRAINT ck_settings_focus CHECK (default_focus_minutes BETWEEN 5 AND 240 AND default_break_minutes BETWEEN 0 AND 60),
    CONSTRAINT ck_settings_sound CHECK (focus_sound IN ('NONE', 'RAIN', 'BROWN', 'WHITE')),
    CONSTRAINT ck_settings_retention CHECK (ai_retention_days BETWEEN 0 AND 3650)
);

-- Progressive onboarding: only the essential answers; the rest is learned later from real use.
CREATE TABLE user_onboarding (
    user_id         VARCHAR(36)  PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    focus_areas     VARCHAR(200) NOT NULL,
    main_goal       VARCHAR(200),
    struggles       VARCHAR(300),
    distractions    VARCHAR(300),
    habit_to_build  VARCHAR(120),
    habit_to_reduce VARCHAR(120),
    skill_to_learn  VARCHAR(60),
    created_at      TIMESTAMPTZ  NOT NULL,
    updated_at      TIMESTAMPTZ  NOT NULL
);

-- Notification controls. Every category can be switched off; quiet hours may wrap past midnight.
-- Reminders are never sent during a running focus session, quiet hours or while paused.
CREATE TABLE notification_preferences (
    user_id                 VARCHAR(36) PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    plan_reminder           BOOLEAN  NOT NULL DEFAULT TRUE,
    plan_minute             SMALLINT NOT NULL DEFAULT 480,
    focus_reminder          BOOLEAN  NOT NULL DEFAULT TRUE,
    habit_reminder          BOOLEAN  NOT NULL DEFAULT TRUE,
    learning_reminder       BOOLEAN  NOT NULL DEFAULT FALSE,
    learning_minute         SMALLINT NOT NULL DEFAULT 1200,
    review_reminder         BOOLEAN  NOT NULL DEFAULT TRUE,
    review_minute           SMALLINT NOT NULL DEFAULT 1290,
    weekly_reminder         BOOLEAN  NOT NULL DEFAULT TRUE,
    weekly_day              SMALLINT NOT NULL DEFAULT 7,
    weekly_minute           SMALLINT NOT NULL DEFAULT 1140,
    hourly_checkin          BOOLEAN  NOT NULL DEFAULT FALSE,
    max_per_day             SMALLINT NOT NULL DEFAULT 6,
    browser_push            BOOLEAN  NOT NULL DEFAULT FALSE,
    quiet_enabled           BOOLEAN  NOT NULL DEFAULT TRUE,
    quiet_start_minute      SMALLINT NOT NULL DEFAULT 1350,
    quiet_end_minute        SMALLINT NOT NULL DEFAULT 420,
    reminders_paused_until  TIMESTAMPTZ,
    updated_at              TIMESTAMPTZ NOT NULL,
    CONSTRAINT ck_npref_minutes CHECK (plan_minute BETWEEN 0 AND 1439 AND learning_minute BETWEEN 0 AND 1439
        AND review_minute BETWEEN 0 AND 1439 AND weekly_minute BETWEEN 0 AND 1439
        AND quiet_start_minute BETWEEN 0 AND 1439 AND quiet_end_minute BETWEEN 0 AND 1439),
    CONSTRAINT ck_npref_day CHECK (weekly_day BETWEEN 1 AND 7),
    CONSTRAINT ck_npref_max CHECK (max_per_day BETWEEN 0 AND 30)
);

CREATE TABLE notifications (
    id             VARCHAR(36)  PRIMARY KEY,
    user_id        VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    notif_type     VARCHAR(30)  NOT NULL,
    title          VARCHAR(150) NOT NULL,
    body           VARCHAR(500),
    link           VARCHAR(300),
    dedupe_key     VARCHAR(160) UNIQUE,
    read_at        TIMESTAMPTZ,
    dismissed_at   TIMESTAMPTZ,
    snoozed_until  TIMESTAMPTZ,
    created_at     TIMESTAMPTZ  NOT NULL,
    CONSTRAINT ck_notif_type CHECK (notif_type IN ('PLAN', 'FOCUS', 'HABIT', 'LEARNING', 'REVIEW', 'WEEKLY', 'HOURLY',
        'GROUP', 'ACHIEVEMENT', 'SYSTEM'))
);
CREATE INDEX ix_notifications_user ON notifications (user_id, created_at, id);
CREATE INDEX ix_notifications_unread ON notifications (user_id, read_at);

CREATE TABLE notification_delivery_logs (
    id               VARCHAR(36)  PRIMARY KEY,
    notification_id  VARCHAR(36)  NOT NULL REFERENCES notifications (id) ON DELETE CASCADE,
    channel          VARCHAR(20)  NOT NULL,
    outcome          VARCHAR(20)  NOT NULL,
    detail           VARCHAR(300),
    created_at       TIMESTAMPTZ  NOT NULL,
    CONSTRAINT ck_ndl_channel CHECK (channel IN ('IN_APP', 'WEB_PUSH')),
    CONSTRAINT ck_ndl_outcome CHECK (outcome IN ('SENT', 'SKIPPED', 'FAILED'))
);
CREATE INDEX ix_ndl_notification ON notification_delivery_logs (notification_id);

CREATE TABLE push_subscriptions (
    id               VARCHAR(36)   PRIMARY KEY,
    user_id          VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    endpoint         VARCHAR(1000) NOT NULL,
    endpoint_hash    VARCHAR(64)   NOT NULL UNIQUE,
    p256dh           VARCHAR(200)  NOT NULL,
    auth_key         VARCHAR(100)  NOT NULL,
    user_agent       VARCHAR(255),
    created_at       TIMESTAMPTZ   NOT NULL,
    last_success_at  TIMESTAMPTZ
);
CREATE INDEX ix_push_subs_user ON push_subscriptions (user_id);

-- Security / administrative audit trail. Never holds private content (journal text, AI chats, habit notes).
CREATE TABLE audit_logs (
    id           VARCHAR(36)   PRIMARY KEY,
    actor_id     VARCHAR(36),
    event_kind   VARCHAR(40)   NOT NULL,
    target_type  VARCHAR(30),
    target_id    VARCHAR(80),
    details      VARCHAR(1000),
    created_at   TIMESTAMPTZ   NOT NULL
);
CREATE INDEX ix_audit_logs_actor ON audit_logs (actor_id, created_at);
CREATE INDEX ix_audit_logs_created ON audit_logs (created_at);
