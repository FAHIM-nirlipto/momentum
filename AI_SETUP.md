# MOMENTUM - AI Setup (optional)

MOMENTUM works fully without AI. By default `AI_PROVIDER=OFF` and the coach runs in **RULES** mode: a deterministic coach
(`coach/RulesCoach.java`) that answers from your own records. A language model is an optional extra for Premium users.

## How it is wired

```
CoachService / AcademyService
        |
        v
   AiGateway  (the only door to a model; never throws, returns Optional.empty() on any failure)
        |
        v
   LlmClient.from(app.ai)  ->  OFF: null (no client)
                               OLLAMA:            POST {AI_BASE_URL}/api/chat
                               OPENAI_COMPATIBLE: POST {AI_BASE_URL}/v1/chat/completions
```

- `coach/LlmClient.java` - one small HTTP adapter for both protocols. Connect timeout 5 s, read timeout `AI_TIMEOUT_SECONDS`
  (default 60). `AI_API_KEY`, if set, is sent as `Authorization: Bearer ...`. Keys come only from the environment.
- `coach/AiGateway.java` - wraps every call:
  - provider OFF, unreachable, timeout, empty or garbage reply -> `Optional.empty()`, and the caller falls back to rules;
  - after a failure the provider is marked down for a **120-second cool-down**, so the app stays responsive;
  - replies are cut at 6,000 characters;
  - `status()` reports `configured`, `provider`, `model`, `available`, `lastError` (exception class name only).

## Configuration

Environment variables (or `.env`, read by the scripts and Docker Compose):

| Variable | Default | Meaning |
|---|---|---|
| `AI_PROVIDER` | `OFF` | `OFF`, `OLLAMA` or `OPENAI_COMPATIBLE` (case-insensitive; anything else = OFF) |
| `AI_BASE_URL` | `http://localhost:11434` | Server root, **without** `/v1` or `/api` |
| `AI_MODEL` | `llama3.1:8b` | Model name as the server knows it |
| `AI_API_KEY` | empty | Bearer token for hosted APIs |
| `AI_TIMEOUT_SECONDS` | `60` | Read timeout per request |

Restart the backend after changing them.

### OFF (default)

Nothing to do. Coach chat, recommendations and module quizzes all work in rules mode.

### Ollama (local, free, private)

1. Install Ollama from ollama.com (Windows installer; it serves on `http://localhost:11434`).
2. Pull a model:
   ```powershell
   ollama pull llama3.1:8b
   ```
3. In `.env`:
   ```ini
   AI_PROVIDER=OLLAMA
   AI_BASE_URL=http://localhost:11434
   AI_MODEL=llama3.1:8b
   ```
4. `stop.bat`, `start.bat`.

With Docker Compose the backend defaults to `AI_BASE_URL=http://host.docker.internal:11434`, so an Ollama running on the host
is reachable from the container.

An 8B model needs roughly 8 GB of free RAM and answers slowly on CPU-only machines; raise `AI_TIMEOUT_SECONDS` if replies time
out. The nginx config in the Docker frontend allows 180 s for `/api`.

### OpenAI-compatible servers

Any server exposing `POST /v1/chat/completions` (OpenAI, Groq, OpenRouter, LM Studio, vLLM ...):

```ini
AI_PROVIDER=OPENAI_COMPATIBLE
AI_BASE_URL=https://api.openai.com
AI_MODEL=<model name>
AI_API_KEY=<your key>
```

`AI_BASE_URL` must be the part before `/v1/chat/completions` (for LM Studio typically `http://localhost:1234`). Check your
provider's documentation for its base URL and model names.

### Checking it

- `GET /api/v1/system/status` (public): `ai.configured`, `ai.provider`.
- `GET /api/v1/coach/status` (signed in): `configured`, `available`, `lastError`, `userEnabled`, `entitled`,
  `historyEnabled` and the effective `mode` (`AI` or `RULES`).
- If the provider fails, the backend log shows `AI provider ... failed (...); falling back to the rules-based coach`.

## When the model is actually used

All three must be true, otherwise the rules coach answers:

1. A provider is configured and not in cool-down.
2. The user has **AI** switched on in settings (`user_settings.ai_enabled`, default on).
3. The user's plan includes the feature (`billing/Entitlements.java`):

| Feature | Plans | Used by | Without it |
|---|---|---|---|
| `AI_COACH_LLM` | Premium, Pro, Team | `POST /api/v1/coach/chat` | Rules coach reply (free for everyone) |
| `AI_QUIZ` | Premium, Pro, Team | `POST /api/v1/academy/modules/{id}/quiz` | The module's own "can I do this?" checks as recall questions |

Recommendations (`/api/v1/coach/recommendations`) are **always** produced by `RulesCoach`, never by the model.

In dev, the `demo` account has Premium; `newbie` and `admin` are Free. An admin can change plans in the admin dashboard
(`POST /api/v1/admin/users/{id}/plan`).

## What the model receives

From `coach/CoachService.factsText()` (chat) - a compact JSON built from `CoachFacts`, scoped to the signed-in user:

| Sent | Examples |
|---|---|
| Aggregates | focus minutes / sessions / completed count / average length / active days (last 14 days), interruption count, best focus hour, top 3 distraction categories with counts, plan-vs-actual focus minutes (last 7 days), learning minutes (14 days, incl. passive share), entertainment minutes and late-evening entertainment days (7 days), number of days with > 6 h focus |
| Short labels the user wrote | titles of up to 6 active goals (with level, progress, pace, milestone/task counts), active habit titles with kind and 30-day consistency, active learning-path titles with current/target level, today's "main outcome" and planned focus minutes |
| Conversation | the user's message and, when continuing a saved conversation, up to the last 8 messages of it |
| Settings | coaching style (`GENTLE` / `DIRECT` / `ANALYTICAL`) |

**Never sent:** journal entries, weekly-review text, habit/slip/behaviour notes, distraction notes, time-entry descriptions,
display name, email, username, any other user's data.

For `AI_QUIZ` the model receives only the module title, the learning-path title and the module summary. Its output is validated
(`AcademyService.parseQuiz`: JSON, 2-8 questions of 8-400 characters); anything else falls back to the rubric questions, and
the UI note says AI answers can contain mistakes.

If you use a hosted provider, the data above leaves your server - choose a provider whose data policy you accept, or use Ollama.

## Safeguards

The system prompt (`CoachService.SYSTEM_PROMPT`) tells the model to:

- never shame, guilt or lecture; stay under 250 words;
- use only facts from the FACTS block and never invent activity, numbers or history - say so when something is unknown;
- separate "Observation:" from "Suggestion:" and say why;
- suggest small, realistic steps and never propose more than 6 hours of deep work a day or schedules without rest;
- not diagnose; on severe distress, loss of control or self-harm, kindly point to a professional or a crisis service;
- not invent quotes, studies, links or courses;
- offer options - the person decides.

Independently of the model:

- Every chat message is first checked by `RulesCoach`. If it detects distress (phrase list in
  `BehaviorService.DISTRESS_SIGNALS`), the **model is skipped** and a fixed supportive message suggesting professional help is
  returned (`supportSuggested: true`).
- Temperature is 0.4 for chat and 0.3 for quizzes.
- Coach chat is rate-limited to 20 requests per minute per IP.
- Chat history is saved only when the user's `ai_history_enabled` is on, with user-controlled retention (see
  [DATABASE_SETUP.md](DATABASE_SETUP.md)). Saved assistant messages record whether they came from `AI` or `RULES` and which
  provider/model.

## What works without AI

Everything core: goals and planning, daily plan drafts, focus sessions, distraction capture and blocking, habits, behaviour
plans, time tracking and audits, the skill academy (catalog, paths, rubric and project assessments), journal and reviews,
rules-based coach chat and recommendations, experiments, Growth Garden, groups, analytics, reminders, export and deletion.
The only things that need a model are the LLM-written chat replies and AI-generated practice quizzes.
