-- MOMENTUM V2: purpose and planning - goal hierarchy, milestones, dependencies, tasks, daily plans, hourly time blocks.

-- One table for every level of the hierarchy (VISION -> LONG_TERM -> YEARLY -> QUARTERLY -> MONTHLY -> WEEKLY).
-- Daily priorities and hourly actions live in daily_plans / time_blocks and point at tasks, which point at goals.
-- Goals are never hard-deleted by the app: ARCHIVED keeps history (soft delete); the user can still erase all data.
CREATE TABLE goals (
    id               VARCHAR(36)   PRIMARY KEY,
    user_id          VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    parent_id        VARCHAR(36)   REFERENCES goals (id) ON DELETE SET NULL,
    level            VARCHAR(12)   NOT NULL,
    title            VARCHAR(160)  NOT NULL,
    description      VARCHAR(2000),
    why              VARCHAR(1000),
    success_criteria VARCHAR(1000),
    category         VARCHAR(20)   NOT NULL DEFAULT 'PERSONAL',
    status           VARCHAR(12)   NOT NULL DEFAULT 'ACTIVE',
    priority         SMALLINT      NOT NULL DEFAULT 2,
    difficulty       SMALLINT      NOT NULL DEFAULT 3,
    start_date       DATE,
    target_date      DATE,
    estimated_hours  NUMERIC(7,1),
    manual_progress  SMALLINT,
    completed_at     TIMESTAMPTZ,
    archived_at      TIMESTAMPTZ,
    created_at       TIMESTAMPTZ   NOT NULL,
    updated_at       TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_goals_level CHECK (level IN ('VISION', 'LONG_TERM', 'YEARLY', 'QUARTERLY', 'MONTHLY', 'WEEKLY')),
    CONSTRAINT ck_goals_category CHECK (category IN ('CAREER', 'LEARNING', 'HEALTH', 'RELATIONSHIPS', 'FINANCE',
        'SPIRITUAL', 'PERSONAL', 'OTHER')),
    CONSTRAINT ck_goals_status CHECK (status IN ('ACTIVE', 'PAUSED', 'COMPLETED', 'DROPPED', 'ARCHIVED')),
    CONSTRAINT ck_goals_priority CHECK (priority BETWEEN 1 AND 3),
    CONSTRAINT ck_goals_difficulty CHECK (difficulty BETWEEN 1 AND 5),
    CONSTRAINT ck_goals_progress CHECK (manual_progress IS NULL OR manual_progress BETWEEN 0 AND 100),
    CONSTRAINT ck_goals_dates CHECK (target_date IS NULL OR start_date IS NULL OR target_date >= start_date),
    CONSTRAINT ck_goals_not_self CHECK (parent_id IS NULL OR parent_id <> id)
);
CREATE INDEX ix_goals_user ON goals (user_id, status, level);
CREATE INDEX ix_goals_parent ON goals (parent_id);

CREATE TABLE goal_milestones (
    id          VARCHAR(36)  PRIMARY KEY,
    goal_id     VARCHAR(36)  NOT NULL REFERENCES goals (id) ON DELETE CASCADE,
    user_id     VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    title       VARCHAR(160) NOT NULL,
    due_date    DATE,
    done_at     TIMESTAMPTZ,
    sort_order  SMALLINT     NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ  NOT NULL
);
CREATE INDEX ix_milestones_goal ON goal_milestones (goal_id, sort_order);

-- "goal_id cannot really start before depends_on_id is done". Cycles are rejected by the service.
CREATE TABLE goal_dependencies (
    goal_id        VARCHAR(36) NOT NULL REFERENCES goals (id) ON DELETE CASCADE,
    depends_on_id  VARCHAR(36) NOT NULL REFERENCES goals (id) ON DELETE CASCADE,
    user_id        VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at     TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (goal_id, depends_on_id),
    CONSTRAINT ck_goal_dep_self CHECK (goal_id <> depends_on_id)
);

-- Periodic check-ins on a goal ("still relevant? what changed?").
CREATE TABLE goal_reviews (
    id          VARCHAR(36)   PRIMARY KEY,
    goal_id     VARCHAR(36)   NOT NULL REFERENCES goals (id) ON DELETE CASCADE,
    user_id     VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    progress    SMALLINT      NOT NULL,
    still_relevant BOOLEAN    NOT NULL DEFAULT TRUE,
    note        VARCHAR(1000),
    created_at  TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_goal_reviews_progress CHECK (progress BETWEEN 0 AND 100)
);
CREATE INDEX ix_goal_reviews_goal ON goal_reviews (goal_id, created_at);

-- Activity categories: system rows (user_id NULL) plus the user's own. kind drives the time report buckets;
-- nothing is labelled "wasted" - ENTERTAINMENT and REST are legitimate parts of life.
CREATE TABLE activity_categories (
    id          VARCHAR(36)  PRIMARY KEY,
    user_id     VARCHAR(36)  REFERENCES users (id) ON DELETE CASCADE,
    code        VARCHAR(30)  NOT NULL,
    label       VARCHAR(40)  NOT NULL,
    kind        VARCHAR(14)  NOT NULL,
    color       VARCHAR(9)   NOT NULL,
    sort_order  SMALLINT     NOT NULL DEFAULT 100,
    archived    BOOLEAN      NOT NULL DEFAULT FALSE,
    CONSTRAINT ck_actcat_kind CHECK (kind IN ('FOCUS', 'LEARNING', 'WORK', 'HEALTH', 'RELATIONSHIPS', 'SPIRITUAL',
        'ESSENTIAL', 'REST', 'ENTERTAINMENT', 'SLEEP', 'OTHER'))
);
CREATE UNIQUE INDEX uk_actcat_system ON activity_categories (code) WHERE user_id IS NULL;
CREATE UNIQUE INDEX uk_actcat_user ON activity_categories (user_id, code) WHERE user_id IS NOT NULL;

INSERT INTO activity_categories (id, user_id, code, label, kind, color, sort_order) VALUES
 ('00000000-0000-0000-0000-00000000c001', NULL, 'DEEP_WORK',     'Deep Work',          'FOCUS',         '#1f5f4a', 1),
 ('00000000-0000-0000-0000-00000000c002', NULL, 'LEARNING',      'Learning',           'LEARNING',      '#2f6db5', 2),
 ('00000000-0000-0000-0000-00000000c003', NULL, 'WORK',          'Work',               'WORK',          '#4b5d79', 3),
 ('00000000-0000-0000-0000-00000000c004', NULL, 'STUDY',         'Study',              'LEARNING',      '#5b7fd1', 4),
 ('00000000-0000-0000-0000-00000000c005', NULL, 'EXERCISE',      'Exercise',           'HEALTH',        '#3a9b6b', 5),
 ('00000000-0000-0000-0000-00000000c006', NULL, 'FAMILY',        'Family',             'RELATIONSHIPS', '#d08a2e', 6),
 ('00000000-0000-0000-0000-00000000c007', NULL, 'PERSONAL',      'Personal',           'ESSENTIAL',     '#8a7f6a', 7),
 ('00000000-0000-0000-0000-00000000c008', NULL, 'SPIRITUAL',     'Worship / Spiritual','SPIRITUAL',     '#7a5aa8', 8),
 ('00000000-0000-0000-0000-00000000c009', NULL, 'ENTERTAINMENT', 'Entertainment',      'ENTERTAINMENT', '#c0533e', 9),
 ('00000000-0000-0000-0000-00000000c010', NULL, 'SOCIAL_MEDIA',  'Social Media',       'ENTERTAINMENT', '#d06a8c', 10),
 ('00000000-0000-0000-0000-00000000c011', NULL, 'SLEEP',         'Sleep',              'SLEEP',         '#36465e', 11),
 ('00000000-0000-0000-0000-00000000c012', NULL, 'REST',          'Rest',               'REST',          '#7fa8a0', 12),
 ('00000000-0000-0000-0000-00000000c013', NULL, 'UNCLASSIFIED',  'Unclassified',       'OTHER',         '#9aa0a6', 13);

CREATE TABLE tasks (
    id                      VARCHAR(36)   PRIMARY KEY,
    user_id                 VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    goal_id                 VARCHAR(36)   REFERENCES goals (id) ON DELETE SET NULL,
    milestone_id            VARCHAR(36)   REFERENCES goal_milestones (id) ON DELETE SET NULL,
    category_id             VARCHAR(36)   REFERENCES activity_categories (id) ON DELETE SET NULL,
    title                   VARCHAR(200)  NOT NULL,
    notes                   VARCHAR(2000),
    status                  VARCHAR(12)   NOT NULL DEFAULT 'TODO',
    priority                SMALLINT      NOT NULL DEFAULT 2,
    estimate_minutes        SMALLINT,
    due_date                DATE,
    scheduled_date          DATE,
    completed_at            TIMESTAMPTZ,
    created_at              TIMESTAMPTZ   NOT NULL,
    updated_at              TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_tasks_status CHECK (status IN ('TODO', 'IN_PROGRESS', 'DONE', 'SKIPPED', 'CANCELLED')),
    CONSTRAINT ck_tasks_priority CHECK (priority BETWEEN 1 AND 3),
    CONSTRAINT ck_tasks_estimate CHECK (estimate_minutes IS NULL OR estimate_minutes BETWEEN 1 AND 1440)
);
CREATE INDEX ix_tasks_user_status ON tasks (user_id, status);
CREATE INDEX ix_tasks_user_sched ON tasks (user_id, scheduled_date);
CREATE INDEX ix_tasks_goal ON tasks (goal_id);

-- Morning plan: one most-important outcome + up to three priorities (pointing at tasks).
CREATE TABLE daily_plans (
    id                    VARCHAR(36)   PRIMARY KEY,
    user_id               VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    plan_date             DATE          NOT NULL,
    main_outcome          VARCHAR(300),
    priority1_task_id     VARCHAR(36)   REFERENCES tasks (id) ON DELETE SET NULL,
    priority2_task_id     VARCHAR(36)   REFERENCES tasks (id) ON DELETE SET NULL,
    priority3_task_id     VARCHAR(36)   REFERENCES tasks (id) ON DELETE SET NULL,
    planned_focus_minutes SMALLINT      NOT NULL DEFAULT 0,
    rest_note             VARCHAR(300),
    intention             VARCHAR(300),
    committed_at          TIMESTAMPTZ,
    source                VARCHAR(10)   NOT NULL DEFAULT 'USER',
    created_at            TIMESTAMPTZ   NOT NULL,
    updated_at            TIMESTAMPTZ   NOT NULL,
    CONSTRAINT uk_daily_plans UNIQUE (user_id, plan_date),
    CONSTRAINT ck_daily_plans_focus CHECK (planned_focus_minutes BETWEEN 0 AND 960),
    CONSTRAINT ck_daily_plans_source CHECK (source IN ('USER', 'DRAFT'))
);

-- Hourly execution: time blocks inside a day. Overlaps are rejected by the service.
CREATE TABLE time_blocks (
    id            VARCHAR(36)  PRIMARY KEY,
    user_id       VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    block_date    DATE         NOT NULL,
    start_minute  SMALLINT     NOT NULL,
    end_minute    SMALLINT     NOT NULL,
    kind          VARCHAR(12)  NOT NULL,
    label         VARCHAR(160) NOT NULL,
    task_id       VARCHAR(36)  REFERENCES tasks (id) ON DELETE SET NULL,
    status        VARCHAR(12)  NOT NULL DEFAULT 'PLANNED',
    review_note   VARCHAR(500),
    created_at    TIMESTAMPTZ  NOT NULL,
    updated_at    TIMESTAMPTZ  NOT NULL,
    CONSTRAINT ck_blocks_range CHECK (start_minute BETWEEN 0 AND 1439 AND end_minute BETWEEN 1 AND 1440 AND end_minute > start_minute),
    CONSTRAINT ck_blocks_kind CHECK (kind IN ('TASK', 'FOCUS', 'HABIT', 'LEARNING', 'BREAK', 'REST', 'PERSONAL', 'UNAVAILABLE')),
    CONSTRAINT ck_blocks_status CHECK (status IN ('PLANNED', 'STARTED', 'DONE', 'PARTLY', 'SKIPPED', 'RESCHEDULED', 'UNAVAILABLE'))
);
CREATE INDEX ix_blocks_user_date ON time_blocks (user_id, block_date, start_minute);
