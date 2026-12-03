# MOMENTUM

**Own your attention. Build your future.**

MOMENTUM is a personal growth operating system: one calm place to turn a life direction into today's actions, protect
deep focus, build (and break) habits without shame, see where time really goes, and build real skills through
practice and honest assessment. It is designed to help people spend *less* time in apps and more time on meaningful
work - success is measured by progress outside the app, never by screen time.

```
Awareness -> Purpose -> Planning -> Action -> Focus -> Consistency -> Mastery
```

## What's inside

| Area | What you can do |
|---|---|
| Goals | Vision -> long-term -> yearly -> quarterly -> monthly -> weekly goals, milestones, dependencies, pace vs deadline, goal reviews |
| Planner | Morning plan (one outcome + 3 priorities), hourly time blocks with start / skip / reschedule check-ins, realism warnings, tomorrow's draft from tonight's review |
| Deep focus | Timer or continuous sessions with an intention, two-tap distraction capture, pause/extend, honest review; timestamp-based timing (no drift) |
| Distractions | Personal distraction list, focus schedules, emergency overrides with a reason, patterns by trigger/hour; Chrome extension blocks listed websites |
| Habits | Build and reduce habits: cue / habit stacking, two-minute version, environment, reward, recovery plan; consistency and recovery instead of shame streaks |
| Behaviour change | 9-step plan for unwanted habits: triggers, reward, underlying need, friction up/down, replacements, urge & slip log, support suggestion |
| Time | Timer, past entries, corrections, idle trim, day/week reports by category, value ratings, daily/weekly time audit |
| Skill academy | 16 curated roadmaps (Java, Python, full stack, AI/ML, security, cloud, DevOps, QA, writing, maths, languages ...), personal paths, learning sessions, projects with evidence, rubric/quiz assessments - level rises only through assessment |
| Coach | Rules-based coach that works without AI; optional Ollama / OpenAI-compatible model; recommendations with observation + reason; personal experiments |
| Reflection | Evening review, journal, weekly review with frozen snapshot |
| Growth | Growth Garden (one plant per habit/skill), XP for real completed actions only, achievements, personal bests, personal weekly challenge |
| Groups | Small private accountability groups, opt-in shared numbers, check-ins, shared challenges with combined progress (no leaderboards) |
| Privacy | Private by default, export, erase records, delete account, opt-in tracking switches, AI history retention |

## Quick start (Windows)

```bat
setup.bat      :: once: checks Java 21 / Node / Docker, prepares PostgreSQL (portable, no admin), builds everything
start.bat      :: starts database, backend and frontend, prints the URLs and demo accounts
stop.bat
test.bat       :: backend (JUnit + embedded PostgreSQL) and frontend (vitest) tests
reset-database.bat
```

- App: http://localhost:5181 · API: http://localhost:8096/api/v1 · API docs: http://localhost:8096/swagger-ui.html
- Demo accounts (local dev only, password `Momentum2026`): `demo` (3 weeks of demo history, Premium), `newbie` (starts onboarding), `admin`.

Details: [LOCAL_SETUP.md](LOCAL_SETUP.md) · [WINDOWS_SETUP.md](WINDOWS_SETUP.md) · [DATABASE_SETUP.md](DATABASE_SETUP.md) ·
[AI_SETUP.md](AI_SETUP.md) · [BROWSER_EXTENSION_SETUP.md](BROWSER_EXTENSION_SETUP.md) · [TROUBLESHOOTING.md](TROUBLESHOOTING.md)

## Stack

- **Backend:** Java 21, Spring Boot 3.5 (modular monolith), Spring Security (JWT + rotating refresh cookie), Spring Data JPA + JdbcTemplate, Flyway, PostgreSQL 17, OpenAPI.
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS 4, Radix UI, TanStack Query, Zustand, Recharts, Framer Motion; installable PWA.
- **Extension:** Chrome/Edge Manifest V3 (declarativeNetRequest).
- **AI:** provider abstraction - OFF (rules coach), Ollama, any OpenAI-compatible API. Core features never need AI.

## Documentation

| Topic | File |
|---|---|
| Plan & status | [PROJECT_PLAN.md](PROJECT_PLAN.md), [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) |
| Product | [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md), [PRODUCT_DECISIONS.md](PRODUCT_DECISIONS.md), [BUSINESS_STRATEGY.md](BUSINESS_STRATEGY.md) |
| Research | [RESEARCH_FINDINGS.md](RESEARCH_FINDINGS.md), [COMPETITOR_ANALYSIS.md](COMPETITOR_ANALYSIS.md), [BEHAVIORAL_SCIENCE_NOTES.md](BEHAVIORAL_SCIENCE_NOTES.md), [SOURCE_REFERENCES.md](SOURCE_REFERENCES.md) |
| Engineering | [ARCHITECTURE.md](ARCHITECTURE.md), [PRIVACY_AND_SECURITY.md](PRIVACY_AND_SECURITY.md), [MOBILE_ROADMAP.md](MOBILE_ROADMAP.md), [frontend/CONVENTIONS.md](frontend/CONVENTIONS.md) |

## Brand

The product name and tagline are configurable: `APP_NAME` (backend, `.env`) and `VITE_APP_NAME` / `VITE_APP_TAGLINE`
(frontend). Colours live as tokens in `frontend/src/index.css`.

## Honest limits

The web app cannot block or measure other applications; website blocking needs the browser extension; automatic app
tracking needs future native apps (see [MOBILE_ROADMAP.md](MOBILE_ROADMAP.md)). Email delivery and payments are not
connected yet. Book content is never shipped: the research notes contain original summaries only.
