# MOMENTUM - Product Requirements

*Own Your Attention. Build Your Future.*

This document describes the product as implemented in the backend (and the web screens being finished). Research behind it:
[RESEARCH_FINDINGS.md](RESEARCH_FINDINGS.md), [BEHAVIORAL_SCIENCE_NOTES.md](BEHAVIORAL_SCIENCE_NOTES.md),
[COMPETITOR_ANALYSIS.md](COMPETITOR_ANALYSIS.md). Rationale for individual choices: [PRODUCT_DECISIONS.md](PRODUCT_DECISIONS.md).

## 1. Problem statement

People who want to grow lose to five connected problems (detail in RESEARCH_FINDINGS.md section 1):

| # | Problem | What it feels like |
|---|---|---|
| 1 | **Attention** | Phone and web distractions break deep work; blockers are easy to bypass and teach nothing. |
| 2 | **Habits** | Good habits are fragile, one missed day kills motivation; unwanted habits are rarely understood or tracked. |
| 3 | **Purpose** | Daily tasks are disconnected from long-term goals - busy but not progressing. |
| 4 | **Time** | No honest picture of where time goes; planned vs actual is never compared. |
| 5 | **Growth** | Learning a skill has no visible path; progress is invisible and "hours watched" is mistaken for mastery. |

Existing tools solve one slice each, often with shame mechanics, notification spam, surveillance-style tracking or paywalls on
the basics. MOMENTUM connects the slices in one calm, private system.

## 2. Personas

| Persona | Situation | What they need from MOMENTUM |
|---|---|---|
| **The self-taught learner** (e.g. the `demo` account: aspiring Java backend developer) | Studies after work, loses evenings to video and social media. | A roadmap with real projects, short focus sessions that count, honest progress, a link from "become a developer" to tonight's hour. |
| **The overloaded professional** | Many priorities, constant interruptions. | One main outcome per day, realistic time blocks, protected focus with distraction capture, a weekly review. |
| **The habit changer** | Wants to cut late-night scrolling or gaming, has tried streak apps and quit after a miss. | A REDUCE habit with a behaviour plan (triggers, need, friction, replacement), urge logging without judgement, recovery not shame. |
| **The student** | Exams, procrastination, low structure. | Simple dashboard, starter plan from onboarding, small wins, optional small accountability group with friends. |
| **The admin / operator** | Runs an instance for a team or community. | Aggregate health metrics, account and plan management, no access to private content. |

## 3. The transformation path

The product guides a person along one loop, each step backed by a module:

```
 Purpose        Plan            Act             Notice           Reflect          Grow
 vision ->      daily plan ->   focus session ->distraction  ->  evening review ->  XP, garden,
 goals ->       priorities ->   habits ->       capture,         weekly review,    mastery,
 milestones     time blocks     learning        urges, time      experiments       next week's focus
```

Onboarding asks only the essentials (focus areas, one goal, one habit to build, one to reduce, one skill, a rough routine) and
turns the answers into a starter plan the user can change. Nothing is created that the user did not name.

## 4. Functional requirements (as implemented)

### 4.1 Identity and account
- Register (email, username 3-20 chars, display name, password 8-100 chars with a letter and a digit, time zone), sign in
  with username or email, stay signed in via rotating refresh cookie, sign out, change password, forgot/reset password, verify
  email.
- Profile (display name, bio, plant avatar) and settings (time zone, theme, Simple/Advanced dashboard, coaching style
  Gentle/Direct/Analytical, wake/sleep/work hours, daily growth minutes, default focus/break length, focus sound, privacy
  switches, gamification on/off).
- Export all data (JSON), erase all records, delete account (password required).

### 4.2 Goals (purpose)
- Hierarchy VISION -> LONG_TERM -> YEARLY -> QUARTERLY -> MONTHLY -> WEEKLY in one tree; categories (career, learning, health,
  relationships, finance, spiritual, personal, other); why, success criteria, priority, difficulty, dates, estimated hours.
- Milestones, dependencies (cycles rejected, blocked flag), periodic reviews ("still relevant?").
- Progress computed from milestones, tasks and child goals (manual override possible; no components = 0). Pace AHEAD /
  ON_TRACK / BEHIND / OVERDUE against elapsed time.
- Gentle hint when more than 3 top-level goals are active. Goals are archived, not hard-deleted.

### 4.3 Planning
- Tasks linked to goals/milestones/categories; views Open / Today / Done / All.
- Daily plan: one main outcome, up to three priority tasks, planned focus minutes, intention, rest note; commit it.
- Draft plan on request from what is actually open (unfinished priorities, due/overdue), yesterday's "improve" note, and a focus
  target near the recent average (max 6 h). A committed plan is never overwritten.
- Hourly time blocks (task, focus, habit, learning, break, rest, personal, unavailable) with statuses (planned, started, done,
  partly, skipped, rescheduled); overlaps rejected; "what now" view.
- Realism warnings: > 6 h deep focus; blocks filling almost all waking hours; long day without breaks.

### 4.4 Focus
- Start a session with a required intention, optional task/goal, TIMER (1 min - 8 h) or OPEN mode, optional sound.
- Pause, resume, extend (timer only), complete with review (outcome yes/partly/no, quality 1-5, energy 1-5, note), or abandon.
- One live session per user; server-side timestamp timing; credited time capped; stale sessions closed honestly.
- Capture a distraction during the session in two taps (category; internal/external derived; acted on; minutes lost).
- Stats: time in session, completion, interruptions, by hour/day.

### 4.5 Distraction management
- Personal distraction list: websites, apps, activities; rules ALWAYS / FOCUS_BLOCK / SCHEDULE / LIMIT / WARN; allow in
  breaks; daily limits.
- Focus schedules (days + window, may wrap midnight, strict mode).
- Overrides with a reason (1-120 min; 10+ character reason under a strict schedule).
- Distraction log and patterns (categories, internal vs external, acted-on rate, hours, minutes lost, site usage).
- Browser extension enforces website rules (see [BROWSER_EXTENSION_SETUP.md](BROWSER_EXTENSION_SETUP.md)). Apps and
  activities are awareness-only.

### 4.6 Habits
- BUILD and REDUCE habits with identity statement, cue / "after I ..." stacking, minimum (two-minute) version, full version,
  motivation, environment, reward, recovery plan, difficulty, schedule (daily, specific days, N times per week), target minutes,
  preferred time + optional reminder, goal link.
- Daily log: DONE, PARTIAL (minimum version, counts 0.5), SKIPPED (planned rest), MISSED, RESCHEDULED (to a date), SLIP
  (REDUCE). Future days cannot be logged.
- 30-day consistency %, recovery rate, current/best run, total done; analytics across habits. Supportive messages only.

### 4.7 Behaviour change (reduce unwanted habits)
- Nine steps: name it, triggers, reward, underlying need, make the better option easier, make the behaviour harder,
  replacement, review, adjust.
- Triggers (time, place, emotion, people, action, device), replacement behaviours with tried/helped counts, urge/slip log
  (resisted or not, minutes, feeling); slips mirror into the linked REDUCE habit's log.
- Severe-distress phrases or severity 3 set `support_suggested` and show a message recommending professional support.

### 4.8 Time
- Timer (one running), manual entries, corrections, idle trim on stop; no overlaps; entries <= 24 h.
- System + custom categories; value rating per entry (meaningful / neutral / unnecessary) chosen by the user.
- Day and week reports by kind; "untracked" time is reported, not judged. Daily/weekly time audit (where it went, meaningful,
  unnecessary, change next).

### 4.9 Skill Academy
- 16 curated roadmap templates (AI/ML, backend engineering, cloud, communication, cybersecurity, data science, database
  administration, DevOps, frontend, full-stack web, Java backend, language learning, mathematics, Python, software QA, writing).
- Personal learning path from a template or from scratch, fully editable: modules (levels 1-4, "can I do this?" checks), items
  (lesson, exercise, project, practice, reading) with real resource links and evidence.
- Learning sessions by activity (active recall, practice, project, reading, video, review, teaching) with what was learned and
  struggles.
- Assessments: self-rubric, project review (only after the module's projects are done with evidence), AI quiz (Premium).
  Module mastered = score >= 80 **and** all projects done with evidence; path level rises only through mastery.
- Free plan: 2 active paths; Premium: unlimited.

### 4.10 Reflection
- Evening review (accomplished, learned, lost time, distracted by, habits, improve, grateful, mood, energy) with an automatic
  summary of the day's real numbers; free journal entries. Private, never shared.
- Weekly review (wins, challenges, lessons, next focus) stored with a frozen snapshot of the week's numbers vs the previous week.

### 4.11 Coach
- Rules-based recommendations, each with observation + reason + suggested action; accept / dismiss / done; each offered once.
- Chat: rules mode for everyone; LLM mode for Premium when an AI provider is configured and the user allows it. Distress ->
  support message, no model call.
- Conversation history (optional, retention setting), delete one/all.
- Personal experiments (1-60 days) on focus minutes, interruptions, habit consistency, entertainment minutes or learning
  minutes, compared with an equally long baseline period before.

### 4.12 Growth (gamification)
- XP only for completed real actions (focus, habits, tasks, milestones, goals, learning, projects, assessments, reviews, time
  audits, resisted urges), once per action, never removed. Levels, 15 achievements.
- Growth Garden: one plant per habit (stage by repetitions 1/7/21/45/66) and per learning path (items done + modules mastered).
- Personal bests; personal weekly focus challenge about 10% above the user's own 4-week average. Can be switched off.

### 4.13 Accountability groups
- Private groups by invite code (2-20 members), no public discovery, no leaderboards.
- Each member opts in to sharing weekly focus minutes, habit days, learning minutes. Posts (check-in, progress, encourage,
  question), cheers (once per sender/receiver/day), group challenges (combined progress; joining = consent to share that number).
- Free plan: create one group (join any number); Pro/Team: more.

### 4.14 Notifications
- Categories: plan, focus block start, habit, learning, evening review, weekly review, hourly check-in (off by default).
- Quiet hours (default 22:30-07:00), daily cap (default 6), pause, snooze, dismiss; never during a focus session; skipped when
  already done. In-app always; Web Push optional.

### 4.15 Analytics and dashboard
- Today dashboard: plan, priorities, "now", live focus/timer, due habits, learning, time today, week focus, one pending
  recommendation, goals, vision, XP (if enabled), evening review status.
- Analytics overview 7-30 days (Free) up to 365 days and monthly report (Premium). Plain measures only.

### 4.16 Admin
- Aggregate metrics, user search, status change (suspend/deactivate/reactivate), plan assignment, audit log.

## 5. Non-functional requirements

| Area | Requirement |
|---|---|
| Privacy | Private by default; owner-scoped queries; 404 for foreign ids; export/erase/delete; no selling, no ads, no third-party trackers. See [PRIVACY_AND_SECURITY.md](PRIVACY_AND_SECURITY.md). |
| Security | BCrypt(12), 15-min JWT, rotating refresh cookie with reuse detection, rate limits, secrets only from env, start-up refusal on weak secrets. |
| Reliability of numbers | Timing from timestamps; derived numbers computed, not stored; constraints in the database; frozen weekly snapshots. |
| AI independence | Every feature works with `AI_PROVIDER=OFF`; AI failures fall back silently. |
| Time zones | All "today"/daily logic in the user's IANA zone. |
| Accessibility & UI | Mobile-first (works at 360 px), keyboard accessible, visible focus, light/dark themes, loading/empty/error states on every screen. |
| Portability | Runs on Windows without admin rights or Docker; Docker Compose; Linux/macOS scripts. |
| Testability | 65 automated backend tests without external services. |
| Calm | No infinite feeds, no streak-loss alarms, capped reminders, honest wording. |

## 6. Non-goals and ethical rules

- **Not** a surveillance tool: no automatic tracking of apps, screens or full browsing history.
- **No** composite "productivity score", no ranking of people, no public profiles, no leaderboards.
- **No** shame mechanics: missed days never erase history; no "you broke your streak".
- **Not** therapy or medical advice; severe distress gets a pointer to professional help.
- **No** engagement optimisation: time in the app is never counted as progress; reminders exist to help act, not to pull
  people back.
- **No** invented data: the coach and AI use only the user's own records; no fake progress, quotes, studies or links.
- **No** paywall on the core growth loop.
- **Never** sell or share personal data.

## 7. Success metrics

Computed today by `GET /api/v1/admin/dashboard` (aggregates only):

| Metric | Definition |
|---|---|
| Users, new users (7 d) | Count of accounts; created in the last 7 days |
| Weekly active users | Distinct users with a session used in the last 7 days |
| Onboarding completion | % of users with `onboarded = true` |
| **First meaningful action** | % of users who ever completed a focus session, logged a habit DONE/PARTIAL, or finished a task |
| Focus sessions (7 d) and **focus completion rate** | Completed sessions; completed / (completed + abandoned) |
| Habit logs (7 d) | Logs created |
| Milestones done (30 d) | Goal milestones completed |
| Learning sessions (7 d) | Sessions logged |
| Weekly reviews (30 d) | Reviews written |
| Plan distribution, sign-ups per day (30 d), catalog size | Business health |

Per user (shown to the user only): habit consistency and recovery rate, focus time and completion, plan vs actual, learning
minutes and mastered modules, experiment results.

**User-reported improvement** (planned, not yet captured as a structured field): a periodic in-app question ("Compared with a
month ago, do you feel more in control of your attention / closer to your goals?") aggregated anonymously. Until then, the
weekly reviews and experiment outcomes are the qualitative signal, visible only to each user.
