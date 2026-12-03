-- MOMENTUM V7: features derived from BEHAVIORAL_SCIENCE_NOTES.md (section numbers in brackets).

-- Habits: implementation intention "where" [1.2], temptation bundling [1.6], likely obstacle [7.4].
ALTER TABLE habits ADD COLUMN location VARCHAR(120);
ALTER TABLE habits ADD COLUMN pair_with VARCHAR(200);
ALTER TABLE habits ADD COLUMN obstacle VARCHAR(300);

-- Why a habit didn't happen (Fogg's B = MAP troubleshooter) [10.7].
ALTER TABLE habit_logs ADD COLUMN miss_reason VARCHAR(12);
ALTER TABLE habit_logs ADD CONSTRAINT ck_habit_logs_reason CHECK (miss_reason IS NULL OR miss_reason IN
    ('NO_PROMPT', 'TOO_HARD', 'LOW_MOTIVATION', 'NO_TIME', 'UNWELL', 'OTHER'));

-- Self-reported automaticity (4 items, 1..7 each, modelled on the Self-Report Behavioural Automaticity Index) [1.5].
CREATE TABLE habit_automaticity_checks (
    id          VARCHAR(36)  PRIMARY KEY,
    habit_id    VARCHAR(36)  NOT NULL REFERENCES habits (id) ON DELETE CASCADE,
    user_id     VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    answers     VARCHAR(20)  NOT NULL,
    score       NUMERIC(3,2) NOT NULL,
    repetitions INTEGER      NOT NULL,
    checked_at  TIMESTAMPTZ  NOT NULL,
    CONSTRAINT ck_hac_score CHECK (score BETWEEN 1 AND 7)
);
CREATE INDEX ix_hac_habit ON habit_automaticity_checks (habit_id, checked_at);

-- Behaviour plans: the four inverted laws - hide the cue, reframe, (friction up exists), consequence [2.1].
ALTER TABLE behavior_plans ADD COLUMN hide_cue VARCHAR(1000);
ALTER TABLE behavior_plans ADD COLUMN reframe VARCHAR(1000);
ALTER TABLE behavior_plans ADD COLUMN consequence VARCHAR(1000);

-- One-time actions / commitment devices, ticked once [2.4].
CREATE TABLE behavior_actions (
    id          VARCHAR(36)  PRIMARY KEY,
    plan_id     VARCHAR(36)  NOT NULL REFERENCES behavior_plans (id) ON DELETE CASCADE,
    user_id     VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    description VARCHAR(200) NOT NULL,
    done_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ  NOT NULL
);
CREATE INDEX ix_bact_plan ON behavior_actions (plan_id);

-- Focus: pre-session ritual [5.4], deep vs shallow [10.1], "park it" note against attention residue [5.1].
ALTER TABLE focus_sessions ADD COLUMN ritual_done BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE focus_sessions ADD COLUMN depth VARCHAR(8) NOT NULL DEFAULT 'DEEP';
ALTER TABLE focus_sessions ADD COLUMN park_note VARCHAR(500);
ALTER TABLE focus_sessions ADD CONSTRAINT ck_focus_depth CHECK (depth IN ('DEEP', 'SHALLOW'));

-- Distraction capture can park a thought in the task inbox instead of acting on it [6.2].
ALTER TABLE distraction_events ADD COLUMN task_id VARCHAR(36) REFERENCES tasks (id) ON DELETE SET NULL;

-- Goals: WOOP obstacle + if-then plan [7.4] and autonomy check [4.3].
ALTER TABLE goals ADD COLUMN obstacle VARCHAR(300);
ALTER TABLE goals ADD COLUMN if_then_plan VARCHAR(300);
ALTER TABLE goals ADD COLUMN motivation_type VARCHAR(10);
ALTER TABLE goals ADD CONSTRAINT ck_goals_motivation CHECK (motivation_type IS NULL OR motivation_type IN ('OWN', 'MIXED', 'EXTERNAL'));

-- Evening review: "Did I do my highlight?" (Make Time) [10.5].
ALTER TABLE journal_entries ADD COLUMN highlight_done VARCHAR(6);
ALTER TABLE journal_entries ADD CONSTRAINT ck_journal_highlight CHECK (highlight_done IS NULL OR highlight_done IN ('YES', 'PARTLY', 'NO'));

-- Weekly review "stop doing": keep / shrink / pause decisions per habit and goal [6.4].
ALTER TABLE weekly_reviews ADD COLUMN decisions JSONB;

-- Learning: a specific sub-skill target per session (deliberate practice) [10.8].
ALTER TABLE learning_sessions ADD COLUMN target VARCHAR(200);

-- Spaced reviews of finished modules (retrieval practice + spacing) [10.8].
CREATE TABLE learning_reviews (
    id           VARCHAR(36)  PRIMARY KEY,
    module_id    VARCHAR(36)  NOT NULL REFERENCES learning_modules (id) ON DELETE CASCADE,
    user_id      VARCHAR(36)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    round        SMALLINT     NOT NULL,
    due_date     DATE         NOT NULL,
    done_at      TIMESTAMPTZ,
    recall       VARCHAR(6),
    created_at   TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uk_learning_reviews UNIQUE (module_id, round),
    CONSTRAINT ck_lrev_round CHECK (round BETWEEN 1 AND 6),
    CONSTRAINT ck_lrev_recall CHECK (recall IS NULL OR recall IN ('EASY', 'OK', 'HARD'))
);
CREATE INDEX ix_lrev_user_due ON learning_reviews (user_id, due_date) WHERE done_at IS NULL;
