-- MOMENTUM V5: manual time tracking + time audit, and the skill academy (catalog templates + personal learning paths).

-- ended_at NULL = timer running (max one per user). Overlaps between finished entries are rejected by the service.
CREATE TABLE time_entries (
    id               VARCHAR(36)   PRIMARY KEY,
    user_id          VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    category_id      VARCHAR(36)   NOT NULL REFERENCES activity_categories (id),
    task_id          VARCHAR(36)   REFERENCES tasks (id) ON DELETE SET NULL,
    focus_session_id VARCHAR(36)   REFERENCES focus_sessions (id) ON DELETE SET NULL,
    description      VARCHAR(300),
    started_at       TIMESTAMPTZ   NOT NULL,
    ended_at         TIMESTAMPTZ,
    source           VARCHAR(10)   NOT NULL DEFAULT 'MANUAL',
    value_rating     VARCHAR(12),
    created_at       TIMESTAMPTZ   NOT NULL,
    updated_at       TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_time_range CHECK (ended_at IS NULL OR ended_at > started_at),
    CONSTRAINT ck_time_max CHECK (ended_at IS NULL OR ended_at - started_at <= interval '24 hours'),
    CONSTRAINT ck_time_source CHECK (source IN ('MANUAL', 'TIMER', 'FOCUS')),
    CONSTRAINT ck_time_value CHECK (value_rating IS NULL OR value_rating IN ('MEANINGFUL', 'NEUTRAL', 'UNNECESSARY'))
);
CREATE UNIQUE INDEX uk_time_running ON time_entries (user_id) WHERE ended_at IS NULL;
CREATE INDEX ix_time_user_start ON time_entries (user_id, started_at);
CREATE UNIQUE INDEX uk_time_focus ON time_entries (focus_session_id) WHERE focus_session_id IS NOT NULL;

-- Daily / weekly time-audit reflection ("where did my time go, what should change?").
CREATE TABLE time_audits (
    id               VARCHAR(36)   PRIMARY KEY,
    user_id          VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    period           VARCHAR(4)    NOT NULL,
    period_start     DATE          NOT NULL,
    where_it_went    VARCHAR(1000),
    meaningful       VARCHAR(1000),
    unnecessary      VARCHAR(1000),
    change_next      VARCHAR(1000),
    created_at       TIMESTAMPTZ   NOT NULL,
    updated_at       TIMESTAMPTZ   NOT NULL,
    CONSTRAINT uk_time_audits UNIQUE (user_id, period, period_start),
    CONSTRAINT ck_time_audits_period CHECK (period IN ('DAY', 'WEEK'))
);

-- Skill academy catalog: curated roadmap templates loaded from classpath:academy/*.json at startup (idempotent).
CREATE TABLE skill_tracks (
    code         VARCHAR(40)   PRIMARY KEY,
    title        VARCHAR(80)   NOT NULL,
    summary      VARCHAR(500)  NOT NULL,
    category     VARCHAR(20)   NOT NULL,
    prerequisites VARCHAR(500),
    est_hours    SMALLINT      NOT NULL,
    content      JSONB         NOT NULL,
    checksum     VARCHAR(64)   NOT NULL,
    updated_at   TIMESTAMPTZ   NOT NULL
);

-- A user's own learning path (copied from a template or written from scratch, always editable).
-- Proficiency levels: 0 none, 1 beginner, 2 elementary, 3 intermediate, 4 advanced. current_level only moves up
-- through an assessment (self-assessment rubric or project review) - never because time passed.
CREATE TABLE learning_paths (
    id              VARCHAR(36)   PRIMARY KEY,
    user_id         VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    track_code      VARCHAR(40)   REFERENCES skill_tracks (code) ON DELETE SET NULL,
    goal_id         VARCHAR(36)   REFERENCES goals (id) ON DELETE SET NULL,
    title           VARCHAR(120)  NOT NULL,
    why             VARCHAR(500),
    current_level   SMALLINT      NOT NULL DEFAULT 0,
    target_level    SMALLINT      NOT NULL DEFAULT 3,
    weekly_minutes  SMALLINT      NOT NULL DEFAULT 300,
    status          VARCHAR(10)   NOT NULL DEFAULT 'ACTIVE',
    created_at      TIMESTAMPTZ   NOT NULL,
    updated_at      TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_lpath_levels CHECK (current_level BETWEEN 0 AND 4 AND target_level BETWEEN 1 AND 4),
    CONSTRAINT ck_lpath_weekly CHECK (weekly_minutes BETWEEN 15 AND 3000),
    CONSTRAINT ck_lpath_status CHECK (status IN ('ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED'))
);
CREATE INDEX ix_lpath_user ON learning_paths (user_id, status);

CREATE TABLE learning_modules (
    id          VARCHAR(36)   PRIMARY KEY,
    path_id     VARCHAR(36)   NOT NULL REFERENCES learning_paths (id) ON DELETE CASCADE,
    user_id     VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    seq         SMALLINT      NOT NULL,
    title       VARCHAR(120)  NOT NULL,
    summary     VARCHAR(500),
    level       SMALLINT      NOT NULL DEFAULT 1,
    checks      JSONB         NOT NULL DEFAULT '[]',
    status      VARCHAR(10)   NOT NULL DEFAULT 'TODO',
    created_at  TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_lmod_level CHECK (level BETWEEN 1 AND 4),
    CONSTRAINT ck_lmod_status CHECK (status IN ('TODO', 'DOING', 'DONE', 'MASTERED'))
);
CREATE INDEX ix_lmod_path ON learning_modules (path_id, seq);

-- Lessons, exercises, projects and practice items inside a module. resource_url is only ever a real link that
-- comes from the curated catalog or that the user typed in.
CREATE TABLE learning_items (
    id            VARCHAR(36)   PRIMARY KEY,
    module_id     VARCHAR(36)   NOT NULL REFERENCES learning_modules (id) ON DELETE CASCADE,
    user_id       VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    seq           SMALLINT      NOT NULL,
    kind          VARCHAR(10)   NOT NULL,
    title         VARCHAR(160)  NOT NULL,
    detail        VARCHAR(1000),
    resource_url  VARCHAR(500),
    resource_name VARCHAR(120),
    est_minutes   SMALLINT,
    status        VARCHAR(10)   NOT NULL DEFAULT 'TODO',
    evidence      VARCHAR(1000),
    completed_at  TIMESTAMPTZ,
    created_at    TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_litem_kind CHECK (kind IN ('LESSON', 'EXERCISE', 'PROJECT', 'PRACTICE', 'READING')),
    CONSTRAINT ck_litem_status CHECK (status IN ('TODO', 'DOING', 'DONE', 'SKIPPED')),
    CONSTRAINT ck_litem_url CHECK (resource_url IS NULL OR resource_url ~ '^https?://')
);
CREATE INDEX ix_litem_module ON learning_items (module_id, seq);

CREATE TABLE learning_sessions (
    id               VARCHAR(36)   PRIMARY KEY,
    user_id          VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    path_id          VARCHAR(36)   NOT NULL REFERENCES learning_paths (id) ON DELETE CASCADE,
    item_id          VARCHAR(36)   REFERENCES learning_items (id) ON DELETE SET NULL,
    focus_session_id VARCHAR(36)   REFERENCES focus_sessions (id) ON DELETE SET NULL,
    activity         VARCHAR(14)   NOT NULL,
    minutes          SMALLINT      NOT NULL,
    what_learned     VARCHAR(1000),
    struggled_with   VARCHAR(500),
    difficulty       SMALLINT,
    local_date       DATE          NOT NULL,
    created_at       TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_lsess_activity CHECK (activity IN ('ACTIVE_RECALL', 'PRACTICE', 'PROJECT', 'READING', 'VIDEO', 'REVIEW', 'TEACHING')),
    CONSTRAINT ck_lsess_minutes CHECK (minutes BETWEEN 1 AND 720),
    CONSTRAINT ck_lsess_difficulty CHECK (difficulty IS NULL OR difficulty BETWEEN 1 AND 5)
);
CREATE INDEX ix_lsess_user_date ON learning_sessions (user_id, local_date);
CREATE INDEX ix_lsess_path ON learning_sessions (path_id);

-- SELF_RUBRIC = the module's "can I do this without help?" checks, each scored 0..2; PROJECT_REVIEW = a finished
-- project with evidence; AI_QUIZ = questions generated by the coach and self-marked. score is 0..100.
CREATE TABLE assessments (
    id          VARCHAR(36)   PRIMARY KEY,
    user_id     VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    path_id     VARCHAR(36)   NOT NULL REFERENCES learning_paths (id) ON DELETE CASCADE,
    module_id   VARCHAR(36)   REFERENCES learning_modules (id) ON DELETE CASCADE,
    kind        VARCHAR(14)   NOT NULL,
    score       SMALLINT      NOT NULL,
    answers     JSONB,
    notes       VARCHAR(1000),
    taken_at    TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_assess_kind CHECK (kind IN ('SELF_RUBRIC', 'PROJECT_REVIEW', 'AI_QUIZ')),
    CONSTRAINT ck_assess_score CHECK (score BETWEEN 0 AND 100)
);
CREATE INDEX ix_assess_path ON assessments (path_id, taken_at);
