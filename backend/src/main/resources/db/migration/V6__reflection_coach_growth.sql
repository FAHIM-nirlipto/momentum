-- MOMENTUM V6: journal + reviews, AI coach, experiments, gamification, accountability groups, subscriptions.

-- Private by default and never shared: daily review (evening reflection) or a free-form entry.
CREATE TABLE journal_entries (
    id              VARCHAR(36)   PRIMARY KEY,
    user_id         VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    entry_date      DATE          NOT NULL,
    kind            VARCHAR(12)   NOT NULL,
    accomplished    VARCHAR(2000),
    learned         VARCHAR(2000),
    lost_time       VARCHAR(1000),
    distracted_by   VARCHAR(1000),
    habits_note     VARCHAR(1000),
    improve         VARCHAR(1000),
    grateful        VARCHAR(1000),
    body            VARCHAR(8000),
    mood            SMALLINT,
    energy          SMALLINT,
    created_at      TIMESTAMPTZ   NOT NULL,
    updated_at      TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_journal_kind CHECK (kind IN ('DAILY_REVIEW', 'FREE')),
    CONSTRAINT ck_journal_mood CHECK (mood IS NULL OR mood BETWEEN 1 AND 5),
    CONSTRAINT ck_journal_energy CHECK (energy IS NULL OR energy BETWEEN 1 AND 5)
);
CREATE UNIQUE INDEX uk_journal_daily ON journal_entries (user_id, entry_date) WHERE kind = 'DAILY_REVIEW';
CREATE INDEX ix_journal_user_date ON journal_entries (user_id, entry_date);

-- Weekly review: the user's words plus a frozen snapshot of the week's numbers (so later edits don't rewrite history).
CREATE TABLE weekly_reviews (
    id              VARCHAR(36)   PRIMARY KEY,
    user_id         VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    week_start      DATE          NOT NULL,
    wins            VARCHAR(2000),
    challenges      VARCHAR(2000),
    lessons         VARCHAR(2000),
    next_focus      VARCHAR(2000),
    snapshot        JSONB         NOT NULL,
    created_at      TIMESTAMPTZ   NOT NULL,
    updated_at      TIMESTAMPTZ   NOT NULL,
    CONSTRAINT uk_weekly_reviews UNIQUE (user_id, week_start)
);

-- AI coach conversations (kept only when the user allows history; retention is user-controlled).
CREATE TABLE ai_conversations (
    id          VARCHAR(36)   PRIMARY KEY,
    user_id     VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    title       VARCHAR(120)  NOT NULL,
    created_at  TIMESTAMPTZ   NOT NULL,
    updated_at  TIMESTAMPTZ   NOT NULL
);
CREATE INDEX ix_ai_conv_user ON ai_conversations (user_id, updated_at);

CREATE TABLE ai_messages (
    id               VARCHAR(36)   PRIMARY KEY,
    conversation_id  VARCHAR(36)   NOT NULL REFERENCES ai_conversations (id) ON DELETE CASCADE,
    user_id          VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role             VARCHAR(10)   NOT NULL,
    content          TEXT          NOT NULL,
    mode             VARCHAR(10),
    provider         VARCHAR(20),
    model            VARCHAR(80),
    created_at       TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_ai_msg_role CHECK (role IN ('USER', 'ASSISTANT')),
    CONSTRAINT ck_ai_msg_mode CHECK (mode IS NULL OR mode IN ('AI', 'RULES'))
);
CREATE INDEX ix_ai_msg_conv ON ai_messages (conversation_id, created_at);

-- Recommendations always carry the observation they are based on (evidence) and why (reason). The user decides.
CREATE TABLE ai_recommendations (
    id           VARCHAR(36)   PRIMARY KEY,
    user_id      VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind         VARCHAR(20)   NOT NULL,
    title        VARCHAR(160)  NOT NULL,
    body         VARCHAR(1000) NOT NULL,
    observation  VARCHAR(500)  NOT NULL,
    reason       VARCHAR(500)  NOT NULL,
    action_link  VARCHAR(200),
    source       VARCHAR(6)    NOT NULL,
    status       VARCHAR(10)   NOT NULL DEFAULT 'PENDING',
    dedupe_key   VARCHAR(120)  NOT NULL,
    created_at   TIMESTAMPTZ   NOT NULL,
    decided_at   TIMESTAMPTZ,
    CONSTRAINT uk_ai_rec UNIQUE (user_id, dedupe_key),
    CONSTRAINT ck_ai_rec_kind CHECK (kind IN ('FOCUS', 'HABIT', 'PLANNING', 'DISTRACTION', 'LEARNING', 'GOAL', 'REST', 'REVIEW')),
    CONSTRAINT ck_ai_rec_source CHECK (source IN ('RULES', 'AI')),
    CONSTRAINT ck_ai_rec_status CHECK (status IN ('PENDING', 'ACCEPTED', 'DISMISSED', 'DONE'))
);
CREATE INDEX ix_ai_rec_user ON ai_recommendations (user_id, status, created_at);

-- Small personal experiments ("try 15-minute sessions after lunch for a week") with a before/after check.
CREATE TABLE experiments (
    id           VARCHAR(36)   PRIMARY KEY,
    user_id      VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    title        VARCHAR(160)  NOT NULL,
    hypothesis   VARCHAR(500),
    action       VARCHAR(500)  NOT NULL,
    metric       VARCHAR(20)   NOT NULL,
    start_date   DATE          NOT NULL,
    end_date     DATE          NOT NULL,
    baseline     NUMERIC(10,2),
    result       NUMERIC(10,2),
    helped       BOOLEAN,
    status       VARCHAR(10)   NOT NULL DEFAULT 'RUNNING',
    note         VARCHAR(1000),
    created_at   TIMESTAMPTZ   NOT NULL,
    updated_at   TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_exp_metric CHECK (metric IN ('FOCUS_MINUTES', 'INTERRUPTIONS', 'HABIT_CONSISTENCY', 'ENTERTAINMENT_MINUTES', 'LEARNING_MINUTES')),
    CONSTRAINT ck_exp_dates CHECK (end_date >= start_date),
    CONSTRAINT ck_exp_status CHECK (status IN ('RUNNING', 'FINISHED', 'ABANDONED'))
);
CREATE INDEX ix_exp_user ON experiments (user_id, status);

-- Gamification: XP is only granted for real actions (completed focus, habits, tasks, milestones, learning, reviews),
-- at most once per (kind, ref). Nothing is ever taken away.
CREATE TABLE xp_events (
    id          VARCHAR(36)  PRIMARY KEY,
    user_id     VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind        VARCHAR(20)  NOT NULL,
    ref_id      VARCHAR(60)  NOT NULL,
    xp          SMALLINT     NOT NULL,
    local_date  DATE         NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uk_xp UNIQUE (user_id, kind, ref_id),
    CONSTRAINT ck_xp CHECK (xp BETWEEN 1 AND 200)
);
CREATE INDEX ix_xp_user ON xp_events (user_id, local_date);

CREATE TABLE achievements (
    code         VARCHAR(30)  PRIMARY KEY,
    title        VARCHAR(60)  NOT NULL,
    description  VARCHAR(200) NOT NULL,
    icon         VARCHAR(20)  NOT NULL,
    sort_order   SMALLINT     NOT NULL
);
INSERT INTO achievements (code, title, description, icon, sort_order) VALUES
 ('FIRST_FOCUS',      'First deep breath',   'Completed your first focus session.',                        'timer',     1),
 ('FOCUS_10H',        'Ten quiet hours',     'Spent 10 hours in completed focus sessions.',                 'hourglass', 2),
 ('FOCUS_50H',        'Fifty quiet hours',   'Spent 50 hours in completed focus sessions.',                 'mountain',  3),
 ('DEEP_90',          'Long dive',           'Completed a single focus session of 90 minutes or more.',    'waves',     4),
 ('FIRST_HABIT',      'Seed planted',        'Logged a habit for the first time.',                          'sprout',    5),
 ('COMEBACK',         'Comeback',            'Got back to a habit the day after missing it.',               'refresh',   6),
 ('HABIT_30',         'Thirty times',        'Completed one habit 30 times (not necessarily in a row).',    'leaf',      7),
 ('FIRST_GOAL',       'Direction',           'Defined your first goal.',                                    'compass',   8),
 ('MILESTONE',        'Waypoint',            'Completed a goal milestone.',                                 'flag',      9),
 ('GOAL_DONE',        'Summit',              'Completed a goal.',                                           'trophy',    10),
 ('FIRST_PROJECT',    'Builder',             'Finished a learning project with evidence.',                  'hammer',    11),
 ('ASSESSED',         'Honest check',        'Took an assessment of a learning module.',                    'check',     12),
 ('TIME_AUDIT',       'Time aware',          'Completed a time audit.',                                     'clock',     13),
 ('WEEKLY_REVIEW',    'Big picture',         'Completed a weekly review.',                                  'calendar',  14),
 ('URGE_SURFER',      'Urge surfer',         'Noticed an urge and let it pass, five times.',                'wind',      15);

CREATE TABLE user_achievements (
    user_id    VARCHAR(36) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    code       VARCHAR(30) NOT NULL REFERENCES achievements (code),
    earned_at  TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (user_id, code)
);

-- Optional accountability: small private groups joined by invite code. Members choose what they share; nothing
-- private (journal, habit notes, distractions, AI chats) can be shared at all. No leaderboards.
CREATE TABLE accountability_groups (
    id           VARCHAR(36)   PRIMARY KEY,
    name         VARCHAR(80)   NOT NULL,
    description  VARCHAR(500),
    owner_id     VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    invite_code  VARCHAR(12)   NOT NULL UNIQUE,
    max_members  SMALLINT      NOT NULL DEFAULT 8,
    created_at   TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_group_max CHECK (max_members BETWEEN 2 AND 20)
);

CREATE TABLE group_members (
    group_id       VARCHAR(36)  NOT NULL REFERENCES accountability_groups (id) ON DELETE CASCADE,
    user_id        VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role           VARCHAR(8)   NOT NULL DEFAULT 'MEMBER',
    share_focus    BOOLEAN      NOT NULL DEFAULT FALSE,
    share_habits   BOOLEAN      NOT NULL DEFAULT FALSE,
    share_learning BOOLEAN      NOT NULL DEFAULT FALSE,
    joined_at      TIMESTAMPTZ  NOT NULL,
    PRIMARY KEY (group_id, user_id),
    CONSTRAINT ck_gm_role CHECK (role IN ('OWNER', 'MEMBER'))
);
CREATE INDEX ix_gm_user ON group_members (user_id);

CREATE TABLE group_posts (
    id          VARCHAR(36)   PRIMARY KEY,
    group_id    VARCHAR(36)   NOT NULL REFERENCES accountability_groups (id) ON DELETE CASCADE,
    user_id     VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind        VARCHAR(12)   NOT NULL,
    body        VARCHAR(1000) NOT NULL,
    created_at  TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_gpost_kind CHECK (kind IN ('CHECKIN', 'PROGRESS', 'ENCOURAGE', 'QUESTION'))
);
CREATE INDEX ix_gpost_group ON group_posts (group_id, created_at);

CREATE TABLE challenges (
    id           VARCHAR(36)   PRIMARY KEY,
    group_id     VARCHAR(36)   NOT NULL REFERENCES accountability_groups (id) ON DELETE CASCADE,
    created_by   VARCHAR(36)   NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    title        VARCHAR(120)  NOT NULL,
    metric       VARCHAR(20)   NOT NULL,
    target       INTEGER       NOT NULL,
    start_date   DATE          NOT NULL,
    end_date     DATE          NOT NULL,
    created_at   TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ck_chal_metric CHECK (metric IN ('FOCUS_MINUTES', 'HABIT_DAYS', 'LEARNING_MINUTES')),
    CONSTRAINT ck_chal_target CHECK (target BETWEEN 1 AND 100000),
    CONSTRAINT ck_chal_dates CHECK (end_date >= start_date AND end_date - start_date <= 92)
);
CREATE INDEX ix_chal_group ON challenges (group_id);

-- Joining a challenge = consent to share that one number with the group for the challenge period.
CREATE TABLE challenge_participants (
    challenge_id  VARCHAR(36)  NOT NULL REFERENCES challenges (id) ON DELETE CASCADE,
    user_id       VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    joined_at     TIMESTAMPTZ  NOT NULL,
    PRIMARY KEY (challenge_id, user_id)
);

-- Subscription architecture. Payment providers are not integrated; plans are assigned by an admin (MANUAL).
-- Feature entitlements per plan live in code (billing.Entitlements); core growth features are always free.
CREATE TABLE subscriptions (
    user_id      VARCHAR(36)  PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    plan         VARCHAR(10)  NOT NULL DEFAULT 'FREE',
    status       VARCHAR(10)  NOT NULL DEFAULT 'ACTIVE',
    provider     VARCHAR(10)  NOT NULL DEFAULT 'MANUAL',
    started_at   TIMESTAMPTZ  NOT NULL,
    renews_at    TIMESTAMPTZ,
    updated_at   TIMESTAMPTZ  NOT NULL,
    CONSTRAINT ck_sub_plan CHECK (plan IN ('FREE', 'PREMIUM', 'PRO', 'TEAM')),
    CONSTRAINT ck_sub_status CHECK (status IN ('ACTIVE', 'TRIALING', 'CANCELED', 'EXPIRED')),
    CONSTRAINT ck_sub_provider CHECK (provider IN ('MANUAL', 'STRIPE', 'APP_STORE', 'PLAY'))
);

-- Personal access tokens for the browser extension (scope EXTENSION: only /api/v1/extension/**). SHA-256 stored.
CREATE TABLE api_tokens (
    id            VARCHAR(36)  PRIMARY KEY,
    user_id       VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    label         VARCHAR(60)  NOT NULL,
    token_hash    VARCHAR(64)  NOT NULL UNIQUE,
    scope         VARCHAR(12)  NOT NULL DEFAULT 'EXTENSION',
    created_at    TIMESTAMPTZ  NOT NULL,
    last_used_at  TIMESTAMPTZ,
    revoked_at    TIMESTAMPTZ,
    CONSTRAINT ck_api_tokens_scope CHECK (scope IN ('EXTENSION'))
);
CREATE INDEX ix_api_tokens_user ON api_tokens (user_id);