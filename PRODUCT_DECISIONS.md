# MOMENTUM - Product Decisions

A log of the decisions that shape MOMENTUM. Each entry: context, decision, reason, alternatives considered. "BSN x.y" refers to
sections of [BEHAVIORAL_SCIENCE_NOTES.md](BEHAVIORAL_SCIENCE_NOTES.md); "RF" to [RESEARCH_FINDINGS.md](RESEARCH_FINDINGS.md).

---

### D1. Consistency and recovery instead of shame streaks
- **Context:** Streak counters are the most common habit metric and the most common reason people quit after one miss
  (RF 2.1).
- **Decision:** Habits are measured by 30-day **consistency %** (share of scheduled days kept) and **recovery rate** (how often a
  miss is followed by getting back on track). A missed day never erases history. Current/best run exist but are secondary.
  Achievement "Comeback" rewards returning after a miss. (`habit/HabitMath`)
- **Reason:** BSN 9.1 (never miss twice), 9.2 (avoid shame streaks, a lapse is data), 9.4 (show the long view), 1.5
  (repetitions, not days).
- **Alternatives:** Classic streaks (punitive), streak freezes (still frames a miss as failure).

### D2. The minimum (two-minute) version counts as PARTIAL = 0.5
- **Context:** On bad days the full habit is unrealistic; all-or-nothing scoring turns a small effort into a zero.
- **Decision:** Every habit has a minimum version. Logging it records `PARTIAL`, worth 0.5 in consistency; reminders say "Even
  the small version counts". Planned rest is `SKIPPED` and not scheduled.
- **Reason:** BSN 1.4 (start tiny), 1.9 (Goldilocks zone), 9.3 (pre-written recovery plan).
- **Alternatives:** Binary done/not done; free-form percentage (hard to compare, invites over-thinking).

### D3. Timestamp-based focus timing with crediting caps
- **Context:** Browser countdowns drift when tabs sleep or laptops suspend, and a forgotten timer can produce "8 hours of focus".
- **Decision:** The server computes elapsed time from stored instants (`focus/FocusClock`). TIMER sessions never credit more
  than planned; OPEN sessions at most 8 h; sessions stale for 12 h are closed without counting the extra time. One live session
  per user (partial unique index).
- **Reason:** Numbers users can trust; tested in `FocusClockTest` and `FocusIntegrationTest.deviceSleepDoesNotCreateFakeFocusTime`.
- **Alternatives:** Client-side countdown (drifts, can be gamed); trusting the client's reported duration.

### D4. "Time in session", not "attention"
- **Context:** A running timer does not prove concentration.
- **Decision:** All copy and APIs speak of time in focus sessions. The user's own quality rating, outcome and interruptions
  are stored next to it.
- **Reason:** Honesty; BSN 8.2 (measure the right thing, avoid Goodhart's trap).
- **Alternatives:** "Focused attention" claims; webcam/activity heuristics (invasive and still unreliable).

### D5. No composite productivity score
- **Context:** Single scores invite gaming and shame, and hide what actually changed.
- **Decision:** Analytics show plain, explainable measures only (minutes, counts, share of scheduled days). Each number says
  where it comes from. (`analytics/AnalyticsController` documents this.)
- **Reason:** BSN 8.2; RF 2.4 (complexity), trust.
- **Alternatives:** A 0-100 "productivity score" (popular in competitors, opaque).

### D6. Rules coach first; AI optional and aggregate-only
- **Context:** Many users will run without a model; hosted models raise privacy and cost questions; LLMs invent things.
- **Decision:** `RulesCoach` produces all recommendations, each with observation + reason, and answers chat when no model is
  available. An LLM (Ollama or OpenAI-compatible) is optional, Premium-only, and receives a compact fact sheet - aggregates and
  short titles, never journals or notes. Any failure falls back silently with a 120 s cool-down. Distress messages never go to
  the model.
- **Reason:** Core value must not depend on AI; privacy; safety. Details in [AI_SETUP.md](AI_SETUP.md).
- **Alternatives:** AI-first coach (breaks offline/self-hosted use); sending full records to the model.

### D7. Mastery only through assessment plus project evidence
- **Context:** Hours watched are not skill (BSN 10.8).
- **Decision:** A module is MASTERED only with an assessment score >= 80 **and** every project item done with written
  evidence. Path level rises only through mastery, never because time passed. Project review requires finished projects.
- **Reason:** Active recall and deliberate practice over passive consumption; tested in
  `learningPathMasteryRequiresAssessmentAndProjectEvidence`.
- **Alternatives:** Completion = mastery; time-based levels.

### D8. The Growth Garden as the single visual identity
- **Context:** Gamification can easily become a second, competing economy (BSN 11, rule 8).
- **Decision:** One metaphor: each habit and learning path is a plant whose stage comes from real repetitions (1/7/21/45/66) or
  real finished/mastered work. Plant avatars and the "sprout" default carry the same identity.
- **Reason:** BSN 1.7 (make it satisfying, visible progress), 4.1 (identity), 1.5 (repetitions).
- **Alternatives:** RPG characters, coins and shops (Habitica-style) that crowd out intrinsic motivation.

### D9. XP only for completed real actions, never removed
- **Context:** Points for opening the app or toggling checkboxes reward the wrong thing; taking points away is punitive.
- **Decision:** XP is awarded once per (kind, ref) for completed actions (focus, habit, task, milestone, goal, learning,
  project, assessment, reviews, time audit, resisted urge). Focus XP is capped at 30 per session ("longer is not more
  virtuous"). XP is never subtracted. Gamification can be switched off.
- **Reason:** BSN 1.7, 9.2; unique constraint `uk_xp` makes farming impossible.
- **Alternatives:** Daily login bonuses; penalties for misses.

### D10. Personal weekly challenge against your own average; no leaderboards
- **Context:** Comparing with others demotivates most people and rewards over-work.
- **Decision:** The weekly challenge is about 10% above the user's own 4-week average focus (minimum 60 minutes). Groups show
  combined progress toward a shared target, never rankings.
- **Reason:** BSN 1.9 (Goldilocks), 7.3 (specific, challenging goals with feedback); RF 2.6.
- **Alternatives:** Global or group leaderboards.

### D11. Groups share only opt-in numbers
- **Context:** Accountability helps (BSN 1.8, 2.5), but private data must stay private.
- **Decision:** Small invite-only groups (2-20). Each member chooses to share weekly focus minutes, habit days and/or learning
  minutes (all off by default). Journals, notes, distractions, goal details and chats cannot be shared at all. Joining a
  challenge is explicit consent for that one number.
- **Reason:** Social support without exposure.
- **Alternatives:** Public profiles and feeds; sharing everything by default.

### D12. Extension token scoped to four endpoints
- **Context:** The extension needs to work in the background without the user's full session.
- **Decision:** Personal access tokens (`mx_...`, SHA-256 stored, max 5, revocable) accepted only on `/extension/config`,
  `/extension/usage`, `/extension/distractions`, `/extension/overrides`.
- **Reason:** Least privilege - a leaked token cannot read goals or journals. Tested in
  `extensionTokenOnlyOpensTheExtensionEndpoints`.
- **Alternatives:** Reusing the JWT/refresh cookie in the extension; a broad API key.

### D13. Only listed sites are tracked, and only if the user opts in
- **Context:** Automatic time trackers feel like surveillance (RF 2.7).
- **Decision:** The extension never collects URLs, titles or history. With opt-in usage tracking (off by default) it reports
  seconds per day only for sites on the user's own list; the server rejects anything else.
- **Reason:** Privacy; enough data for LIMIT rules and awareness.
- **Alternatives:** Full browsing history (RescueTime-style).

### D14. Reminders are capped, quiet and never during focus
- **Context:** Notification spam is a top complaint (RF 2.2) and contradicts the product's purpose.
- **Decision:** Every category can be turned off; quiet hours (default 22:30-07:00); daily cap (default 6); pause; snooze;
  never during a live focus session; skipped when the thing is already done; deduplicated per day. Hourly check-ins and
  browser push are off by default.
- **Reason:** Reminders exist to help the user act, not to bring them back to the app (BSN 3.4, 6.3).
- **Alternatives:** Engagement-driven re-activation pushes.

### D15. A daily-plan draft never overwrites a committed plan
- **Context:** Automatic planning is helpful, but the user's decision must win.
- **Decision:** `POST /plans/day/{date}/draft` builds a DRAFT from real open work (unfinished priorities, due/overdue tasks,
  yesterday's "improve" note, a focus target near the recent average). It replaces only an uncommitted plan; the user edits and
  commits.
- **Reason:** BSN 7.1 (write down key tasks), 5.4 (protect the start of the day); autonomy.
- **Alternatives:** Auto-scheduling the whole day; no assistance.

### D16. Realism warnings instead of impossible days
- **Context:** Over-planning leads to failure and then abandonment.
- **Decision:** The planner warns when planned deep focus exceeds 6 hours, when blocks fill almost all waking hours, or when a
  long day has no breaks. Drafts never plan more than 6 h of focus. The AI is told the same limit.
- **Reason:** BSN 7.2 (plan realistically), 1.9.
- **Alternatives:** Silent acceptance; hard blocking (too paternalistic).

### D17. Focus on three goals or fewer
- **Context:** Too many active goals dilute effort (BSN 6.4, essentialism).
- **Decision:** More than 3 active top-level goals triggers a gentle hint to pause one (`GoalService.FOCUS_LIMIT = 3`). It is a
  hint, not a block. Goals are archived, not deleted.
- **Reason:** BSN 6.4, 11 (rule 5: active goals are capped).
- **Alternatives:** Hard limit; no guidance.

### D18. The free plan keeps every core feature
- **Context:** Paywalls on basics and billing traps are a major complaint (RF 2.3).
- **Decision:** Goals, planner, focus, habits, behaviour plans, time tracking, journal, reviews, rules coach, roadmaps (2 active
  paths), analytics up to 30 days, groups (create 1, join any) and full export are free forever. Paid plans add AI, longer
  analytics, unlimited paths and more groups (`billing/Entitlements`).
- **Reason:** The mission works only if anyone can use the growth loop; trust drives word of mouth.
- **Alternatives:** Freemium with a crippled core; free trial then paywall.

### D19. JdbcTemplate for domain modules, JPA for identity
- **Context:** Most domain screens are aggregations over dates in the user's time zone.
- **Decision:** JPA for identity/user/notification/audit entities; plain SQL via `JdbcTemplate` for all domain modules, every
  statement owner-scoped.
- **Reason:** Explicit, fast aggregate queries (FILTER, generate_series, JSONB, ON CONFLICT), no N+1 or lazy-loading surprises,
  owner filter visible in each query.
- **Alternatives:** JPA everywhere; a query DSL (jOOQ) - more tooling for little gain at this size.

### D20. Portable PostgreSQL for no-admin Windows
- **Context:** Many target users (students, office PCs) cannot install services or Docker.
- **Decision:** `scripts\pg-local.ps1` runs the official PostgreSQL 17 binaries from a folder, data in `.local\pgdata`, no
  installer, no admin. Docker Compose remains an alternative. Tests use an embedded PostgreSQL so they need neither.
- **Reason:** One real database engine everywhere (no H2 dialect drift), zero-friction setup.
- **Alternatives:** H2 for local dev (behaviour differs from production); requiring Docker.

### D21. Distraction capture in two taps
- **Context:** If logging a distraction is slow, nobody does it, and the moment of awareness is lost.
- **Decision:** During a session (and on the extension's blocked page) recording a distraction needs only a category
  (the API's single required field); internal vs external is derived from the category. Acted-on, minutes lost and a note are
  optional.
- **Reason:** BSN 6.1 (internal vs external triggers), 6.2 (capture the thought instead of acting on it).
- **Alternatives:** Full forms; no capture (blocking only teaches nothing).

### D22. REDUCE habits with behaviour plans, and a support suggestion on distress
- **Context:** Few tools help reduce unwanted habits; some users describe serious struggles.
- **Decision:** REDUCE habits pair with a nine-step behaviour plan (triggers, reward, underlying need, friction up/down,
  replacement, review). Urges and slips are logged without judgement; "resisted" urges earn XP. Distress phrases or severity 3
  show a message suggesting professional support; the product never diagnoses or claims to treat addiction.
- **Reason:** BSN 2.1-2.5, 3.2, 9.2; safety.
- **Alternatives:** Abstinence counters only; positioning as therapy.

### D23. Websites only can be enforced; apps are awareness-only - and the UI says so
- **Context:** A web app and a browser extension cannot block desktop or phone apps.
- **Decision:** The distraction list accepts websites, apps and activities, but only websites are enforced (by the extension).
  The product states this honestly; native enforcement is on the roadmap.
- **Reason:** No false promises; RF 3 capability matrix; [MOBILE_ROADMAP.md](MOBILE_ROADMAP.md).
- **Alternatives:** Implying blocking that does not happen.

### D24. Nothing is labelled "wasted"
- **Context:** Rest, family time and entertainment are part of a good life; judging them breeds guilt.
- **Decision:** Time categories have neutral kinds; the user rates entries as meaningful / neutral / unnecessary; "untracked"
  time is reported, not judged.
- **Reason:** No shame (BSN 9.2); the user's values decide (BSN 4.3).
- **Alternatives:** "Productive vs unproductive" labels.

### D25. Weekly reviews store a frozen snapshot
- **Context:** Later edits (e.g. correcting a time entry) would silently rewrite last week's story.
- **Decision:** The weekly review saves the week's numbers as JSON next to the user's words.
- **Reason:** BSN 8.1 (regular review), 8.3 (fresh starts on a weekly landmark); an honest record.
- **Alternatives:** Always recompute history.

### D26. Measure real progress, not time in app
- **Context:** Engagement metrics push products toward addictive design.
- **Decision:** Admin metrics are first meaningful action, focus completion, habit logs, milestones, learning sessions and
  weekly reviews - not session length or screen time. Focus mode hides navigation.
- **Reason:** The product's purpose is time well spent outside the app. See [BUSINESS_STRATEGY.md](BUSINESS_STRATEGY.md).
- **Alternatives:** DAU/time-in-app as north star.

---

## Evidence-based enhancements (migration V7, second pass through the book notes)

A second, line-by-line pass over [BEHAVIORAL_SCIENCE_NOTES.md](BEHAVIORAL_SCIENCE_NOTES.md) (built from the user's
*Atomic Habits* PDF and the *Powerful Focus* summary PDF) found principles the first release did not support yet.
Each was added only where the evidence label is RESEARCH or a clearly-labelled FRAMEWORK used as a UX heuristic.

| # | Feature | Notes section | Evidence | Where |
|---|---|---|---|---|
| E1 | Habit "When + Where" sentence ("After I ..., I will ... at ...") | 1.2 implementation intentions | RESEARCH (Gollwitzer & Sheeran 2006) | habits.location, HabitForm |
| E2 | "Pair it with something you enjoy" | 1.6 temptation bundling | RESEARCH, modest (Milkman et al. 2014) | habits.pair_with |
| E3 | Likely obstacle + if-then recovery on habits; WOOP on goals | 7.4 mental contrasting | RESEARCH (Duckworth et al. 2011) | habits.obstacle, goals.obstacle / if_then_plan |
| E4 | Habit-strength curve shown as a MODEL, plus a 4-item self-rated automaticity check | 1.5 repetitions, not days | RESEARCH (Lally et al. 2010; SRBAI-style items) | HabitService.strength, habit_automaticity_checks |
| E5 | "What got in the way?" on missed days + troubleshooter (prompt -> ability -> motivation) | 10.7 B = MAP | FRAMEWORK (Fogg) | habit_logs.miss_reason, HabitService.troubleshoot, coach rule |
| E6 | Step-up suggestion when a habit is kept >= 90 % for 2+ weeks | 1.9 Goldilocks rule | MIXED / FRAMEWORK | coach rule "ramp" (user decides) |
| E7 | Soft cap: hint beyond 5 active habits | 8.2 measure the right thing | FRAMEWORK | HabitList.capHint |
| E8 | Fresh-start restart suggestion on Mondays / the 1st for lapsed habits | 8.3 fresh start | RESEARCH (Dai, Milkman & Riis 2014) | coach rule |
| E9 | Behaviour plan: hide the cue / reframe / consequence (with friction up/down) | 2.1 inverted laws | FRAMEWORK; parts RESEARCH | behavior_plans.hide_cue, reframe, consequence |
| E10 | One-time actions checklist | 2.4 commitment devices | RESEARCH (Ariely & Wertenbroch 2002) | behavior_actions |
| E11 | 90-second "ride the urge" timer | 2.3 urge surfing | small-trial RESEARCH | BehaviorPlan UI |
| E12 | Pre-focus ritual checklist; your own quality with vs without it | 5.4, 6.3 | FRAMEWORK, tested on the user's own data | focus_sessions.ritual_done, coach rule |
| E13 | Deep / shallow tag; deep minutes in reviews | 10.1 Deep Work | FRAMEWORK | focus_sessions.depth |
| E14 | "Park it" note on ending a session, offered when resuming | 5.1 attention residue | RESEARCH (Leroy 2009) | focus_sessions.park_note, /focus/resume-hint |
| E15 | Captured thought -> task inbox instead of acting on it | 6.2 | RESEARCH (Masicampo & Baumeister 2011) | distraction_events.task_id |
| E16 | Personal estimate multiplier (median actual / estimate) | 7.2 planning fallacy | RESEARCH (Buehler, Griffin & Ross 1994) | PlanService.estimateMultiplier |
| E17 | Autonomy check on goals ("Would you still pursue this if nobody knew?") | 4.3 | partly RESEARCH (self-determination theory) | goals.motivation_type, coach rule |
| E18 | "Did I do my highlight?" in the evening review | 10.5 Make Time | FRAMEWORK | journal_entries.highlight_done |
| E19 | Weekly "stop doing": keep / shrink / pause / drop | 6.4 eliminate | FRAMEWORK | weekly_reviews.decisions (PAUSE/DROP applied) |
| E20 | Identity evidence in the weekly review | 4.1 identity-based habits | MIXED | WeeklyReview.identityEvidence |
| E21 | Spaced reviews of finished modules (+1, +3, +7, +21, +60 days; HARD pulls the next one closer) | 10.8 spacing + retrieval | RESEARCH (Cepeda et al. 2006; Roediger & Karpicke 2006) | learning_reviews |
| E22 | Learning session "what exactly will you practise?" | 10.8 deliberate practice | RESEARCH (with caveats) | learning_sessions.target |

Deliberately NOT added: money-based habit contracts (2.5, MIXED evidence and payments are not integrated), the
"phone presence" claim (6.3, replications inconsistent), and any "21 days" framing.