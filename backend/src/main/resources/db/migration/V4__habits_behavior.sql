-- MOMENTUM V4: habit transformation (build + reduce), habit logs, behavior-change plans, triggers, replacements, slips.

-- BUILD = a habit to establish; REDUCE = a habit to cut back (has a behavior plan). Schedules: DAILY,
-- SPECIFIC_DAYS (days_mask bit0 = Monday .. bit6 = Sunday) or WEEKLY_TIMES (n times per week, any days).
CREATE TABLE habits (
    id                  VARCHAR(36)   PRIMARY KEY,
    user_id             VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind                VARCHAR(8)    NOT NULL,
    title               VARCHAR(120)  NOT NULL,
    identity_statement  VARCHAR(200),
    cue                 VARCHAR(200),
    stack_after_habit_id VARCHAR(36)  REFERENCES habits (id) ON DELETE SET NULL,
    current_behavior    VARCHAR(300),
    desired_behavior    VARCHAR(300),
    motivation          VARCHAR(500),
    environment         VARCHAR(500),
    minimum_action      VARCHAR(200),
    full_action         VARCHAR(200),
    reward              VARCHAR(200),
    recovery_plan       VARCHAR(500),
    difficulty          SMALLINT      NOT NULL DEFAULT 2,
    schedule            VARCHAR(14)   NOT NULL DEFAULT 'DAILY',
    days_mask           SMALLINT      NOT NULL DEFAULT 127,
    times_per_week      SMALLINT,
    target_minutes      SMALLINT,
    preferred_minute    SMALLINT,
    reminder_enabled    BOOLEAN       NOT NULL DEFAULT FALSE,
    goal_id             VARCHAR(36)   REFERENCES goals (id) ON DELETE SET NULL,
    category_id         VARCHAR(36)   REFERENCES activity_categories (id) ON DELETE SET NULL,
    status              VARCHAR(10)   NOT NULL DEFAULT 'ACTIVE',
    start_date          DATE          NOT NULL,
    created_at          TIMESTAMPTZ   NOT NULL,
    updated_at          TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_habits_kind CHECK (kind IN ('BUILD', 'REDUCE')),
    CONSTRAINT ck_habits_schedule CHECK (schedule IN ('DAILY', 'SPECIFIC_DAYS', 'WEEKLY_TIMES')),
    CONSTRAINT ck_habits_days CHECK (days_mask BETWEEN 1 AND 127),
    CONSTRAINT ck_habits_times CHECK ((schedule = 'WEEKLY_TIMES') = (times_per_week IS NOT NULL)
        AND (times_per_week IS NULL OR times_per_week BETWEEN 1 AND 7)),
    CONSTRAINT ck_habits_difficulty CHECK (difficulty BETWEEN 1 AND 5),
    CONSTRAINT ck_habits_target CHECK (target_minutes IS NULL OR target_minutes BETWEEN 1 AND 1440),
    CONSTRAINT ck_habits_pref CHECK (preferred_minute IS NULL OR preferred_minute BETWEEN 0 AND 1439),
    CONSTRAINT ck_habits_status CHECK (status IN ('ACTIVE', 'PAUSED', 'ARCHIVED')),
    CONSTRAINT ck_habits_not_self CHECK (stack_after_habit_id IS NULL OR stack_after_habit_id <> id)
);
CREATE INDEX ix_habits_user ON habits (user_id, status);

-- One row per habit per local day. BUILD: DONE / PARTIAL / SKIPPED (planned rest) / MISSED / RESCHEDULED.
-- REDUCE: DONE means "kept within my plan today"; SLIP means it happened (minutes = time spent). No row = not logged.
CREATE TABLE habit_logs (
    id              VARCHAR(36)  PRIMARY KEY,
    habit_id        VARCHAR(36)  NOT NULL REFERENCES habits (id) ON DELETE CASCADE,
    user_id         VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    log_date        DATE         NOT NULL,
    status          VARCHAR(12)  NOT NULL,
    minutes         SMALLINT,
    rescheduled_to  DATE,
    note            VARCHAR(500),
    logged_minute   SMALLINT,
    created_at      TIMESTAMPTZ  NOT NULL,
    updated_at      TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uk_habit_logs UNIQUE (habit_id, log_date),
    CONSTRAINT ck_habit_logs_status CHECK (status IN ('DONE', 'PARTIAL', 'SKIPPED', 'MISSED', 'RESCHEDULED', 'SLIP')),
    CONSTRAINT ck_habit_logs_minutes CHECK (minutes IS NULL OR minutes BETWEEN 0 AND 1440),
    CONSTRAINT ck_habit_logs_resched CHECK ((status = 'RESCHEDULED') = (rescheduled_to IS NOT NULL)),
    CONSTRAINT ck_habit_logs_minute CHECK (logged_minute IS NULL OR logged_minute BETWEEN 0 AND 1439)
);
CREATE INDEX ix_habit_logs_user_date ON habit_logs (user_id, log_date);

-- Behaviour-change coach: understand a recurring unwanted behaviour, then change cues, friction and replacement.
-- This is a self-help tool, not therapy: support_suggested is set when the user describes severe distress.
CREATE TABLE behavior_plans (
    id                  VARCHAR(36)   PRIMARY KEY,
    user_id             VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    habit_id            VARCHAR(36)   REFERENCES habits (id) ON DELETE SET NULL,
    behavior            VARCHAR(200)  NOT NULL,
    when_it_happens     VARCHAR(300),
    reward_obtained     VARCHAR(300),
    underlying_need     VARCHAR(14),
    friction_up         VARCHAR(1000),
    friction_down       VARCHAR(1000),
    target              VARCHAR(200),
    daily_limit_minutes SMALLINT,
    baseline_minutes    SMALLINT,
    severity            SMALLINT      NOT NULL DEFAULT 2,
    support_suggested   BOOLEAN       NOT NULL DEFAULT FALSE,
    step                SMALLINT      NOT NULL DEFAULT 1,
    status              VARCHAR(10)   NOT NULL DEFAULT 'ACTIVE',
    review_note         VARCHAR(1000),
    created_at          TIMESTAMPTZ   NOT NULL,
    updated_at          TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_bplan_need CHECK (underlying_need IS NULL OR underlying_need IN ('BOREDOM', 'STRESS', 'FATIGUE',
        'LONELINESS', 'AVOIDANCE', 'HABIT', 'CURIOSITY', 'REWARD', 'OTHER')),
    CONSTRAINT ck_bplan_limit CHECK (daily_limit_minutes IS NULL OR daily_limit_minutes BETWEEN 0 AND 1440),
    CONSTRAINT ck_bplan_baseline CHECK (baseline_minutes IS NULL OR baseline_minutes BETWEEN 0 AND 1440),
    CONSTRAINT ck_bplan_severity CHECK (severity BETWEEN 1 AND 3),
    CONSTRAINT ck_bplan_step CHECK (step BETWEEN 1 AND 9),
    CONSTRAINT ck_bplan_status CHECK (status IN ('ACTIVE', 'PAUSED', 'ARCHIVED'))
);
CREATE INDEX ix_bplan_user ON behavior_plans (user_id, status);

CREATE TABLE behavior_triggers (
    id           VARCHAR(36)  PRIMARY KEY,
    plan_id      VARCHAR(36)  NOT NULL REFERENCES behavior_plans (id) ON DELETE CASCADE,
    user_id      VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind         VARCHAR(10)  NOT NULL,
    description  VARCHAR(200) NOT NULL,
    created_at   TIMESTAMPTZ  NOT NULL,
    CONSTRAINT ck_btrig_kind CHECK (kind IN ('TIME', 'PLACE', 'EMOTION', 'PEOPLE', 'ACTION', 'DEVICE'))
);
CREATE INDEX ix_btrig_plan ON behavior_triggers (plan_id);

CREATE TABLE replacement_behaviors (
    id           VARCHAR(36)  PRIMARY KEY,
    plan_id      VARCHAR(36)  NOT NULL REFERENCES behavior_plans (id) ON DELETE CASCADE,
    user_id      VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    description  VARCHAR(200) NOT NULL,
    tried_count  INTEGER      NOT NULL DEFAULT 0,
    helped_count INTEGER      NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ  NOT NULL,
    CONSTRAINT ck_repl_counts CHECK (tried_count >= 0 AND helped_count >= 0 AND helped_count <= tried_count)
);
CREATE INDEX ix_repl_plan ON replacement_behaviors (plan_id);

-- An urge or a slip, recorded without judgement. resisted = the urge passed without acting on it.
CREATE TABLE behavior_events (
    id              VARCHAR(36)  PRIMARY KEY,
    plan_id         VARCHAR(36)  NOT NULL REFERENCES behavior_plans (id) ON DELETE CASCADE,
    user_id         VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    trigger_id      VARCHAR(36)  REFERENCES behavior_triggers (id) ON DELETE SET NULL,
    replacement_id  VARCHAR(36)  REFERENCES replacement_behaviors (id) ON DELETE SET NULL,
    resisted        BOOLEAN      NOT NULL,
    minutes         SMALLINT     NOT NULL DEFAULT 0,
    feeling         VARCHAR(14),
    note            VARCHAR(500),
    occurred_at     TIMESTAMPTZ  NOT NULL,
    local_date      DATE         NOT NULL,
    local_minute    SMALLINT     NOT NULL,
    CONSTRAINT ck_bevt_minutes CHECK (minutes BETWEEN 0 AND 1440),
    CONSTRAINT ck_bevt_feeling CHECK (feeling IS NULL OR feeling IN ('BOREDOM', 'STRESS', 'FATIGUE', 'LONELINESS',
        'AVOIDANCE', 'HABIT', 'CURIOSITY', 'REWARD', 'OTHER'))
);
CREATE INDEX ix_bevt_plan ON behavior_events (plan_id, occurred_at);
CREATE INDEX ix_bevt_user_date ON behavior_events (user_id, local_date);
