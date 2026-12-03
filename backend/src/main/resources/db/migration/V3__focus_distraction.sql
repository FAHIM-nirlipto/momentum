-- MOMENTUM V3: deep focus sessions, distraction capture, distraction management (block lists, schedules, overrides).

-- Timing is timestamp based: elapsed = (ended_at or now) - started_at - paused_seconds - (now - paused_at if paused).
-- A running timer is NOT proof of attention: focused_seconds is "time inside the session", and the user's own
-- quality rating + interruptions are stored next to it.
CREATE TABLE focus_sessions (
    id               VARCHAR(36)   PRIMARY KEY,
    user_id          VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    task_id          VARCHAR(36)   REFERENCES tasks (id) ON DELETE SET NULL,
    goal_id          VARCHAR(36)   REFERENCES goals (id) ON DELETE SET NULL,
    intention        VARCHAR(300)  NOT NULL,
    mode             VARCHAR(10)   NOT NULL,
    planned_seconds  INTEGER,
    break_seconds    INTEGER       NOT NULL DEFAULT 0,
    status           VARCHAR(10)   NOT NULL DEFAULT 'RUNNING',
    started_at       TIMESTAMPTZ   NOT NULL,
    paused_at        TIMESTAMPTZ,
    paused_seconds   INTEGER       NOT NULL DEFAULT 0,
    pause_count      SMALLINT      NOT NULL DEFAULT 0,
    ended_at         TIMESTAMPTZ,
    focused_seconds  INTEGER,
    local_date       DATE          NOT NULL,
    start_minute     SMALLINT      NOT NULL,
    outcome          VARCHAR(8),
    quality          SMALLINT,
    energy           SMALLINT,
    review_note      VARCHAR(1000),
    sound            VARCHAR(20)   NOT NULL DEFAULT 'NONE',
    created_at       TIMESTAMPTZ   NOT NULL,
    updated_at       TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_focus_mode CHECK (mode IN ('TIMER', 'OPEN')),
    CONSTRAINT ck_focus_status CHECK (status IN ('RUNNING', 'PAUSED', 'COMPLETED', 'ABANDONED')),
    CONSTRAINT ck_focus_planned CHECK ((mode = 'TIMER' AND planned_seconds BETWEEN 60 AND 28800) OR (mode = 'OPEN' AND planned_seconds IS NULL)),
    CONSTRAINT ck_focus_outcome CHECK (outcome IS NULL OR outcome IN ('YES', 'PARTLY', 'NO')),
    CONSTRAINT ck_focus_quality CHECK (quality IS NULL OR quality BETWEEN 1 AND 5),
    CONSTRAINT ck_focus_energy CHECK (energy IS NULL OR energy BETWEEN 1 AND 5),
    CONSTRAINT ck_focus_paused CHECK ((status = 'PAUSED') = (paused_at IS NOT NULL))
);
-- At most one live (running or paused) session per user.
CREATE UNIQUE INDEX uk_focus_live ON focus_sessions (user_id) WHERE status IN ('RUNNING', 'PAUSED');
CREATE INDEX ix_focus_user_date ON focus_sessions (user_id, local_date);

-- Reference list of distraction categories (internal triggers vs external ones).
CREATE TABLE distraction_categories (
    code     VARCHAR(20) PRIMARY KEY,
    label    VARCHAR(40) NOT NULL,
    source   VARCHAR(10) NOT NULL,
    sort_order SMALLINT  NOT NULL,
    CONSTRAINT ck_dcat_source CHECK (source IN ('INTERNAL', 'EXTERNAL'))
);
INSERT INTO distraction_categories (code, label, source, sort_order) VALUES
 ('SOCIAL_MEDIA',  'Social media',            'EXTERNAL', 1),
 ('VIDEO',         'YouTube / video',         'EXTERNAL', 2),
 ('MESSAGING',     'Messages / chat',         'EXTERNAL', 3),
 ('BROWSING',      'Random browsing',         'INTERNAL', 4),
 ('ENTERTAINMENT', 'Games / entertainment',   'INTERNAL', 5),
 ('NOTIFICATION',  'A notification',          'EXTERNAL', 6),
 ('PEOPLE',        'Someone interrupted',     'EXTERNAL', 7),
 ('THOUGHT',       'Intrusive thought / worry','INTERNAL', 8),
 ('FATIGUE',       'Tired / sleepy',          'INTERNAL', 9),
 ('HUNGER',        'Hungry / thirsty',        'INTERNAL', 10),
 ('BOREDOM',       'Bored / task felt hard',  'INTERNAL', 11),
 ('OTHER',         'Something else',          'INTERNAL', 12);

-- One distraction moment, captured in two taps. session_id is set when it happened during a focus session.
CREATE TABLE distraction_events (
    id             VARCHAR(36)  PRIMARY KEY,
    user_id        VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    session_id     VARCHAR(36)  REFERENCES focus_sessions (id) ON DELETE CASCADE,
    category       VARCHAR(20)  NOT NULL REFERENCES distraction_categories (code),
    trigger_source VARCHAR(10)  NOT NULL,
    acted_on       BOOLEAN      NOT NULL DEFAULT FALSE,
    minutes_lost   SMALLINT     NOT NULL DEFAULT 0,
    note           VARCHAR(300),
    source         VARCHAR(10)  NOT NULL DEFAULT 'MANUAL',
    occurred_at    TIMESTAMPTZ  NOT NULL,
    local_date     DATE         NOT NULL,
    local_minute   SMALLINT     NOT NULL,
    CONSTRAINT ck_devt_trigger CHECK (trigger_source IN ('INTERNAL', 'EXTERNAL')),
    CONSTRAINT ck_devt_minutes CHECK (minutes_lost BETWEEN 0 AND 600),
    CONSTRAINT ck_devt_source CHECK (source IN ('MANUAL', 'EXTENSION'))
);
CREATE INDEX ix_devt_user_date ON distraction_events (user_id, local_date);
CREATE INDEX ix_devt_session ON distraction_events (session_id);

-- The user's personal distraction list (websites / apps / activities). Enforcement is only possible where a
-- platform integration exists (today: the Chrome extension for websites). Apps/activities are awareness-only.
CREATE TABLE distraction_items (
    id                   VARCHAR(36)  PRIMARY KEY,
    user_id              VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind                 VARCHAR(10)  NOT NULL,
    pattern              VARCHAR(200) NOT NULL,
    label                VARCHAR(80),
    rule                 VARCHAR(12)  NOT NULL DEFAULT 'FOCUS_BLOCK',
    daily_limit_minutes  SMALLINT,
    allow_in_breaks      BOOLEAN      NOT NULL DEFAULT TRUE,
    enabled              BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at           TIMESTAMPTZ  NOT NULL,
    CONSTRAINT ck_ditem_kind CHECK (kind IN ('WEBSITE', 'APP', 'ACTIVITY')),
    CONSTRAINT ck_ditem_rule CHECK (rule IN ('FOCUS_BLOCK', 'SCHEDULE', 'ALWAYS', 'LIMIT', 'WARN')),
    CONSTRAINT ck_ditem_limit CHECK (daily_limit_minutes IS NULL OR daily_limit_minutes BETWEEN 1 AND 1440),
    CONSTRAINT uk_ditem UNIQUE (user_id, kind, pattern)
);

-- Focus schedules: recurring windows in which SCHEDULE-rule items are blocked. days_mask bit0 = Monday .. bit6 = Sunday.
CREATE TABLE focus_schedules (
    id            VARCHAR(36)  PRIMARY KEY,
    user_id       VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    label         VARCHAR(80)  NOT NULL,
    days_mask     SMALLINT     NOT NULL,
    start_minute  SMALLINT     NOT NULL,
    end_minute    SMALLINT     NOT NULL,
    strict        BOOLEAN      NOT NULL DEFAULT FALSE,
    enabled       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL,
    CONSTRAINT ck_fsched_days CHECK (days_mask BETWEEN 1 AND 127),
    CONSTRAINT ck_fsched_range CHECK (start_minute BETWEEN 0 AND 1439 AND end_minute BETWEEN 0 AND 1439 AND start_minute <> end_minute)
);

-- Temporary access granted with a reason (emergency override). Strict mode requires a reason of 10+ characters.
CREATE TABLE access_overrides (
    id          VARCHAR(36)  PRIMARY KEY,
    user_id     VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    pattern     VARCHAR(200) NOT NULL,
    reason      VARCHAR(300) NOT NULL,
    minutes     SMALLINT     NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL,
    expires_at  TIMESTAMPTZ  NOT NULL,
    CONSTRAINT ck_override_minutes CHECK (minutes BETWEEN 1 AND 120)
);
CREATE INDEX ix_override_user ON access_overrides (user_id, expires_at);

-- OPT-IN only (user_settings.extension_usage_tracking): seconds per site per local day, reported by the extension
-- for sites on the user's own distraction list. No URLs, no page titles, no full browsing history.
CREATE TABLE site_usage (
    user_id     VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    usage_date  DATE         NOT NULL,
    pattern     VARCHAR(200) NOT NULL,
    seconds     INTEGER      NOT NULL DEFAULT 0,
    blocked_attempts INTEGER NOT NULL DEFAULT 0,
    updated_at  TIMESTAMPTZ  NOT NULL,
    PRIMARY KEY (user_id, usage_date, pattern),
    CONSTRAINT ck_site_usage CHECK (seconds BETWEEN 0 AND 86400 AND blocked_attempts >= 0)
);
