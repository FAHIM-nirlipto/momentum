# MOMENTUM frontend conventions

React 18 + TypeScript (strict) + Vite + Tailwind v4 + TanStack Query + Zustand + Radix primitives + Recharts + lucide-react + sonner.
The backend (Spring Boot, `http://localhost:8096`, proxied by Vite under `/api`) owns ALL business rules. The UI sends
intent, renders what the server returns and shows validation messages. Never re-implement scoring, progress, streaks,
consistency or timing math in components - read the computed fields from the API.

## Files and routing
- Every screen is a file under `src/features/<area>/<Screen>.tsx` with a **default export** (routes in `src/App.tsx` are lazy).
- Screen-local helpers can live in the same folder (e.g. `src/features/goals/GoalForm.tsx`, named export).
- Use `useParams` / `useNavigate` / `<Link>` from `react-router-dom` (v6).
- Navigation is 5 areas defined in `src/components/layout/nav.ts`. A new screen goes into an area's `items` (it then shows
  as a tab automatically) - never add a sixth top-level item without a strong reason.
- UX rule: one obvious primary action per screen; secondary options go behind "More options" / a "..." menu. Core actions
  (log a habit, start focus, capture) must take one or two taps.

## Data
- `import { http } from "@/lib/api"` → `http.get<T>(path, query?)`, `http.post<T>(path, body?)`, `http.put<T>(path, body)`, `http.del<T>(path)`.
  Paths are relative to `/api/v1` (e.g. `http.get<GoalList>("/goals")`). The `{ data }` envelope is unwrapped for you.
- Types: `import type { ... } from "@/lib/types"` (mirror the backend exactly; add a local interface if something is missing).
- Queries: `useQuery({ queryKey: ["goals"], queryFn: () => http.get<GoalList>("/goals") })`.
  Query keys: first segment = area ("dashboard", "goals", "goal", "tasks", "plan", "focus", "habits", "habit", "behavior",
  "time", "academy", "path", "journal", "weekly", "coach", "growth", "groups", "group", "settings", "notifications", "analytics", "admin").
- Mutations: `useAction(fn, { invalidate: [["goals"], ["dashboard"]], success: "Saved" })` from `@/lib/hooks` (toasts errors for you).
  Most write endpoints return the updated object - you can also `qc.setQueryData` with it.
- Errors: `errorMessage(err)` from `@/lib/api`; `ApiError.fields` has per-field messages (show them next to inputs).
- `useNow(ms)` from `@/lib/hooks` re-renders on an interval (display only).

## UI kit (use these, keep the look consistent)
- `@/components/ui/button`: `<Button variant="accent|default|secondary|outline|ghost|danger|link" size="sm|default|lg|icon|icon-sm" loading>`.
  Primary action = `variant="accent"`.
- `@/components/ui/input`: `Input`, `Textarea`, `Label`, `Field` (label + control + error/hint).
- `@/components/ui/misc`: `Card`, `CardHeader`, `PageHeader` (every screen starts with one), `ProgressBar`, `Skeleton`, `Spinner`,
  `EmptyState` (icon + title + description + action), `ErrorState`, `Pill`, `Badge`, `Switch`, `Tabs/TabsList/TabsTrigger/TabsContent`,
  `Segmented`, `Select`, `Avatar`.
- `@/components/ui/dialog`: `Dialog`, `DialogTrigger`, `DialogContent` (`sheet` prop = bottom sheet on mobile), `DialogClose`, plus the
  header/footer/confirm helpers exported there (read the file).
- `@/components/layout/Shared`: `StatTile`, `Note` (honest small print), `chart(i)` colours, `chartAxis`, `chartTooltip`, `APP_NAME`.
- `@/lib/format`: `label`, `dateLabel`, `shortDate`, `clock`, `timeAgo`, `minutes`, `duration`, `hms`, `isoDate`, `addDays`, `mondayOf`,
  `minuteToTime`, `timeToMinute`, `daysFromMask`, `WEEKDAYS`, `LEVEL_LABELS`, `PACE_LABELS`, `KIND_LABELS`.
- Icons: `lucide-react`. Toasts: `import { toast } from "sonner"`. Animations: `framer-motion` (subtle, purposeful only).
- Charts: `recharts` (`ResponsiveContainer`, `BarChart`, `AreaChart`, `PieChart`...). Colours only via `chart(i)` / CSS vars.

## Design rules
- Calm, premium, minimal: warm neutral background, cards `rounded-3xl`, generous spacing (`space-y-6`), `font-display` for big headings/numbers.
- Tailwind tokens only (no hex colours): `bg-bg bg-surface bg-surface-2 border-border text-fg text-muted bg-accent text-accent-fg
  bg-accent-soft text-accent-strong bg-spark text-spark bg-spark-soft text-success bg-success-soft text-danger bg-danger-soft
  text-warning bg-warning-soft text-info bg-info-soft`. Dark mode works automatically through the tokens.
- Mobile-first: everything must work at 360px wide; use `grid gap-4 sm:grid-cols-2 lg:grid-cols-3` patterns. No horizontal scroll.
- Accessibility: real `<button>`/`<label>`, `aria-label` on icon-only buttons, visible focus, form errors with `role="alert"`.
- Every screen has loading (Skeleton/Spinner), empty (EmptyState with a helpful action) and error (ErrorState with retry) states.
- **Every visible button must work.** No placeholders, no "coming soon", no TODOs, no dead links.

## Product rules (non-negotiable)
- No shame or guilt wording. Missed days are normal; talk about consistency and getting back on track, not broken streaks.
- Never claim a timer proves concentration ("time in focus sessions", not "focused attention").
- Don't label rest, family or entertainment as "wasted". Use the user's own value ratings.
- Show where a number comes from (small `Note`). No invented scores.
- Private by default: never suggest sharing private data.
- AI is optional: the coach works in RULES mode; never block a feature on AI.
- Websites can only be blocked via the browser extension; apps/activities on the distraction list are awareness-only. Say so honestly.
