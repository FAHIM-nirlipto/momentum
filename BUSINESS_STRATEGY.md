# MOMENTUM - Business Strategy

**MOMENTUM optimises for time well spent outside the app.** Success is a person who focused, kept a habit, learned a skill and
lived their day - not a person who spent more minutes in MOMENTUM. Every metric, feature and pricing choice below follows
from that.

## 1. Target segments

| Segment | Why they buy | Where to reach them |
|---|---|---|
| **Self-taught learners and career switchers** (developers, data, cloud, languages) | Skill roadmaps with project evidence + protected study time + habit support in one place | Developer communities, bootcamp alumni, YouTube/learning creators, university clubs |
| **Students** (university, competitive exams) | Plan, focus, reduce phone/social media time, small study groups | Campus ambassadors, study communities, group invites |
| **Knowledge workers / remote professionals** | One main outcome per day, deep work, honest time picture, weekly review | Productivity newsletters, LinkedIn, desktop-first (extension) |
| **People reducing a habit** (late-night scrolling, gaming, video) | REDUCE habits with behaviour plans and urge logging, without shame | Content about digital wellbeing; word of mouth |
| **Later: teams and education** (bootcamps, schools, employers) | Programmes with privacy-respecting aggregate insights | Direct sales once the `TEAM` plan is built |

Beachhead: **desktop-first learners and students**, because the web app + browser extension already cover their main
distractions (websites) and the Skill Academy covers their goal.

## 2. Positioning

Full comparison: [COMPETITOR_ANALYSIS.md](COMPETITOR_ANALYSIS.md).

> "Why am I doing this, and did today move it?" - one calm loop from vision to today's focus session to the weekly review.

| Instead of | MOMENTUM offers |
|---|---|
| Forest / Freedom / Opal (block or punish) | Blocking that asks *what pulled you here* and turns it into patterns; overrides with a reason |
| Streaks / Habitica / Duolingo streak pressure | Consistency %, recovery rate, the minimum version counts, nothing lost after a miss |
| RescueTime (automatic surveillance) | Manual-first time tracking, value ratings by the user, opt-in tracking only of sites you listed |
| Todoist / TickTick (tasks without purpose) | Goal hierarchy -> milestones -> daily priorities -> focus sessions |
| Duolingo (paths for languages only) | 16 roadmap templates across programming, data, cloud, security, communication, writing, maths, languages - mastery by evidence |
| Fabulous (billing complaints) | A free core forever and transparent plans |
| AI-first coaches | A rules coach that always works; AI optional, private, aggregate-only |

## 3. Pricing tiers (as implemented)

Plans and entitlements live in `backend/.../billing/Entitlements.java`. **No payment provider is integrated yet** - plans are
assigned by an admin, and the public catalogue (`GET /api/v1/billing/plans`) intentionally has no prices.

| Plan | Code | What it includes |
|---|---|---|
| **Free - core forever** | `FREE` | Goals, planner, deep focus, habits, behaviour plans, time tracking, journal, weekly reviews, rules-based coach, skill roadmaps (2 active paths), analytics up to 30 days, groups (create 1, join any), full data export, browser extension. |
| **Premium** | `PREMIUM` | + AI coach chat (`AI_COACH_LLM`, when the operator configured a model), AI practice quizzes (`AI_QUIZ`), advanced analytics (`ADVANCED_ANALYTICS`: 90/365-day ranges, monthly growth report), unlimited learning paths (`UNLIMITED_PATHS`). |
| **Professional** | `PRO` | Everything in Premium + more accountability groups (`GROUPS_PLUS`). |
| **Teams / Education** | `TEAM` | Same entitlements as Pro today; shared programmes with aggregate insights are **roadmap**. |

Principles: never paywall the core loop; paid features are extras that cost money to run (AI) or serve power users;
no dark patterns (trial-end reminder, one-click cancel, no "pay to save your streak").

Price points are **not decided**; they are hypotheses for the experiments below.

## 4. Acquisition

- **Content that teaches, not hypes:** the behavioural-science notes behind the product (habit design, distraction capture,
  realistic planning) as articles and short videos.
- **The Skill Academy as an entry point:** public roadmap pages (the catalogue endpoint is public) - "Java backend roadmap with
  real projects" - leading to "start this path".
- **Browser extension listing** (after store publication) for people searching for a site blocker.
- **Groups as the referral loop** (see 7).
- **Communities and campuses:** ambassadors, study groups, bootcamp partners.
- **Self-hosting / white-label:** `APP_NAME` makes the product brandable for schools and communities - a route to the
  Teams/Education segment.

## 5. Activation - the first meaningful action

The admin dashboard tracks **first meaningful action**: the share of users who ever completed a focus session, logged a habit
as done/partial, or finished a task.

How the product drives it:

1. Onboarding asks only essentials and creates a small starter plan (one goal, one habit to build, one to reduce, one learning
   path) - from the user's own words.
2. The Today dashboard shows one recommended next step (rules coach, with the reason).
3. The first focus session is short and easy to win; the first habit has a two-minute minimum version.
4. The first achievements ("First deep breath", "Seed planted", "Direction") mark real actions only.

Target: a new user completes one meaningful action in the first session.

## 6. Retention through real progress

Retention must come from results the user can see, not from compulsion:

- visible progress on goals (milestones, pace), habits (consistency, recovery, the Growth Garden), skills (mastered modules,
  project evidence) and focus (personal bests, weekly challenge vs own average);
- the evening review and the weekly review as rituals that show what actually happened;
- experiments that prove to the user what works for them;
- gentle, capped reminders that never fire during focus and stop when the job is done.

What we explicitly do **not** use: streak-loss fear, infinite feeds, public leaderboards, re-engagement spam, variable-reward
loops, or time-in-app as a goal.

Leading indicators (from the admin dashboard): focus completion rate, habit logs per week, milestones done, learning sessions,
weekly reviews written, weekly active users.

## 7. Referral loops

- **Accountability groups** are the built-in loop: a member creates a private group (free plan: one) and shares the invite
  code with friends, classmates or colleagues. Groups stay small (2-20), share only opt-in numbers and show combined progress,
  so inviting someone never exposes private data.
- **Group challenges** ("50 hours of focus together this month") give a reason to invite.
- **Cheers** (one per person per day) keep the tone supportive.
- Later: shareable, opt-in "milestone reached" or "module mastered" cards (no private details).

## 8. Pricing experiments (once payments exist)

| Experiment | Question |
|---|---|
| Price level per region | Purchasing-power-adjusted prices vs a single global price - conversion and refunds |
| Monthly vs annual emphasis | Annual uptake without hurting trust |
| Trial vs no trial for Premium | Does a 7-day AI trial (with a reminder before it ends) increase paid conversion? |
| Packaging | Is "unlimited paths" or "advanced analytics" the stronger reason to upgrade than AI? |
| Student / education discount | Uptake in the beachhead segment |

Guardrails: the free core never shrinks during experiments; cancellation stays one click; every experiment is measured on
conversion **and** on progress metrics (completion rate, weekly reviews), not revenue alone.

## 9. Internationalisation

- The backend is already time-zone aware per user (all "today" logic uses the user's IANA zone) and stores neutral codes
  instead of display text for categories and statuses.
- Next: externalise UI strings, locale-aware formatting, translate the roadmap catalogue and coach texts; start with markets
  where the team has language and community access (for example Bangla alongside English), then expand.
- Regional pricing and local payment methods come with the payments phase.

## 10. Market expansion

1. **Web + extension** (now): desktop learners, students, knowledge workers.
2. **Android** (largest mobile share in many growth markets; app blocking possible) - [MOBILE_ROADMAP.md](MOBILE_ROADMAP.md).
3. **iOS** (Screen Time APIs, entitlement needed early).
4. **Desktop companion** for app blocking.
5. **Teams / Education**: bootcamps, universities, employers - with aggregate-only insights; the privacy model is a selling
   point, not an obstacle.

## 11. Metrics

North-star idea: **people who made real progress this week** - focused, kept a habit, advanced a skill or reviewed their week.

Computed today by `GET /api/v1/admin/dashboard` (aggregates only, no private content):

| Metric | Use |
|---|---|
| Users, new users (7 d), sign-ups per day (30 d) | Acquisition |
| Onboarding completion % | Activation funnel |
| First meaningful action % | Activation |
| Weekly active users | Reach (not a goal by itself) |
| Focus sessions (7 d), focus completion rate % | Core value delivered |
| Habit logs (7 d) | Habit engagement with real behaviour |
| Milestones done (30 d) | Goal progress |
| Learning sessions (7 d) | Skill progress |
| Weekly reviews (30 d) | Reflection ritual |
| Users per plan | Monetisation |
| Skill tracks in catalogue | Content |

Planned: an optional, anonymous **user-reported improvement** check-in ("Do you feel more in control of your time than a month
ago?"). Not built yet.

Not measured on purpose: time in app, session length, notification open rates as goals.

## 12. Commitments

- We never sell personal data and never show ads.
- The core growth loop stays free.
- The product is judged by the progress people make in their lives, outside the app.
