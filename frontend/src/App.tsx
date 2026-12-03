import { Suspense, lazy, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { hasSessionHint, useAuth } from "@/stores/auth";
import { lastRefreshWasNetworkError, refreshSession } from "@/lib/api";
import type { Role } from "@/lib/types";
import { Spinner } from "@/components/ui/misc";
import { AppShell } from "@/components/layout/AppShell";

const Landing = lazy(() => import("@/features/public/Landing"));
const Login = lazy(() => import("@/features/public/Login"));
const Register = lazy(() => import("@/features/public/Register"));
const AccountRecovery = lazy(() => import("@/features/public/AccountRecovery"));
const Onboarding = lazy(() => import("@/features/onboarding/Onboarding"));

const Dashboard = lazy(() => import("@/features/today/Dashboard"));
const Planner = lazy(() => import("@/features/planning/Planner"));
const Goals = lazy(() => import("@/features/goals/Goals"));
const GoalDetail = lazy(() => import("@/features/goals/GoalDetail"));

const FocusMode = lazy(() => import("@/features/focus/FocusMode"));
const FocusSummary = lazy(() => import("@/features/focus/FocusSummary"));
const FocusHistory = lazy(() => import("@/features/focus/FocusHistory"));
const Distractions = lazy(() => import("@/features/distractions/Distractions"));
const TimeTracking = lazy(() => import("@/features/time/TimeTracking"));
const TimeAudit = lazy(() => import("@/features/time/TimeAudit"));

const Habits = lazy(() => import("@/features/habits/Habits"));
const HabitForm = lazy(() => import("@/features/habits/HabitForm"));
const HabitDetail = lazy(() => import("@/features/habits/HabitDetail"));
const BehaviorList = lazy(() => import("@/features/behavior/BehaviorList"));
const BehaviorPlan = lazy(() => import("@/features/behavior/BehaviorPlan"));
const Academy = lazy(() => import("@/features/academy/Academy"));
const TrackDetail = lazy(() => import("@/features/academy/TrackDetail"));
const PathPage = lazy(() => import("@/features/academy/PathPage"));
const LearningSession = lazy(() => import("@/features/academy/LearningSession"));

const Coach = lazy(() => import("@/features/coach/Coach"));
const DailyReview = lazy(() => import("@/features/review/DailyReview"));
const WeeklyReview = lazy(() => import("@/features/review/WeeklyReview"));
const Analytics = lazy(() => import("@/features/analytics/Analytics"));
const Growth = lazy(() => import("@/features/growth/Growth"));
const Groups = lazy(() => import("@/features/groups/Groups"));
const GroupDetail = lazy(() => import("@/features/groups/GroupDetail"));
const Settings = lazy(() => import("@/features/settings/Settings"));
const Admin = lazy(() => import("@/features/admin/Admin"));

function FullPageSpinner() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <Spinner />
    </div>
  );
}

function RequireAuth({ children, roles }: { children: React.ReactNode; roles?: Role[] }) {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === "loading") return <FullPageSpinner />;
  if (status === "anonymous") return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (roles && !user?.roles.some((r) => roles.includes(r))) return <Navigate to="/today" replace />;
  return <>{children}</>;
}

/** Users who haven't finished onboarding are sent there first (they can still skip it inside). */
function RequireOnboarded({ children }: { children: React.ReactNode }) {
  const onboarded = useAuth((s) => s.user?.onboarded ?? true);
  return onboarded ? <>{children}</> : <Navigate to="/onboarding" replace />;
}

export function App() {
  const status = useAuth((s) => s.status);
  const clear = useAuth((s) => s.clear);

  // restore the session from the HttpOnly refresh cookie (only if this browser signed in before)
  useEffect(() => {
    if (status !== "loading") return;
    if (!hasSessionHint()) {
      clear();
      return;
    }
    void refreshSession().then((ok) => {
      // a network failure (offline, navigation aborted the request) is not a sign-out: keep the hint
      if (!ok) clear(lastRefreshWasNetworkError);
    });
  }, [status, clear]);

  return (
    <Suspense fallback={<FullPageSpinner />}>
      <Routes>
        <Route path="/" element={status === "authenticated" ? <Navigate to="/today" replace /> : status === "loading" ? <FullPageSpinner /> : <Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<AccountRecovery />} />
        <Route path="/reset-password" element={<AccountRecovery />} />
        <Route path="/verify-email" element={<AccountRecovery />} />
        <Route path="/onboarding" element={<RequireAuth><Onboarding /></RequireAuth>} />
        {/* Focus mode is full-screen and distraction-free: no navigation shell. */}
        <Route path="/focus" element={<RequireAuth><FocusMode /></RequireAuth>} />
        <Route element={<RequireAuth><RequireOnboarded><AppShell /></RequireOnboarded></RequireAuth>}>
          <Route path="/today" element={<Dashboard />} />
          <Route path="/planner" element={<Planner />} />
          <Route path="/planner/:date" element={<Planner />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/goals/:id" element={<GoalDetail />} />

          <Route path="/focus/history" element={<FocusHistory />} />
          <Route path="/focus/sessions/:id" element={<FocusSummary />} />
          <Route path="/distractions" element={<Distractions />} />
          <Route path="/time" element={<TimeTracking />} />
          <Route path="/time/audit" element={<TimeAudit />} />
          <Route path="/time/audit/:date" element={<TimeAudit />} />

          <Route path="/habits" element={<Habits />} />
          <Route path="/habits/new" element={<HabitForm />} />
          <Route path="/habits/:id/edit" element={<HabitForm />} />
          <Route path="/habits/:id" element={<HabitDetail />} />
          <Route path="/behavior" element={<BehaviorList />} />
          <Route path="/behavior/new" element={<BehaviorPlan />} />
          <Route path="/behavior/:id" element={<BehaviorPlan />} />
          <Route path="/academy" element={<Academy />} />
          <Route path="/academy/tracks/:code" element={<TrackDetail />} />
          <Route path="/academy/paths/:id" element={<PathPage />} />
          <Route path="/academy/paths/:id/session" element={<LearningSession />} />

          <Route path="/coach" element={<Coach />} />
          <Route path="/review/daily" element={<DailyReview />} />
          <Route path="/review/daily/:date" element={<DailyReview />} />
          <Route path="/review/weekly" element={<WeeklyReview />} />
          <Route path="/review/weekly/:date" element={<WeeklyReview />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/growth" element={<Growth />} />
          <Route path="/groups" element={<Groups />} />
          <Route path="/groups/:id" element={<GroupDetail />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/:tab" element={<Settings />} />
          <Route path="/admin" element={<RequireAuth roles={["ADMIN"]}><Admin /></RequireAuth>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
