/**
 * API shapes (responses arrive as { data } and are unwrapped by the client). Field names mirror the backend's
 * camelCase aliases exactly. Dates are "YYYY-MM-DD", instants are ISO strings, minutes are numbers.
 */

export interface ApiErrorBody {
  error: { code: string; message: string; fields?: Record<string, string> };
}

// ---------------------------------------------------------------- identity / settings

export type Role = "USER" | "ADMIN";

export interface Settings {
  timezone: string;
  theme: "system" | "light" | "dark";
  dashboardMode: "SIMPLE" | "ADVANCED";
  coachingStyle: "GENTLE" | "DIRECT" | "ANALYTICAL";
  wakeMinute: number;
  sleepMinute: number;
  workStartMinute: number;
  workEndMinute: number;
  dailyGrowthMinutes: number;
  defaultFocusMinutes: number;
  defaultBreakMinutes: number;
  focusSound: "NONE" | "RAIN" | "BROWN" | "WHITE";
  trackDistractions: boolean;
  extensionUsageTracking: boolean;
  aiEnabled: boolean;
  aiHistoryEnabled: boolean;
  aiRetentionDays: number;
  gamificationEnabled: boolean;
}

export interface Me {
  id: string;
  username: string;
  displayName: string;
  email: string;
  emailVerified: boolean;
  roles: Role[];
  onboarded: boolean;
  settings: Settings;
}

export interface AuthResponse {
  accessToken: string;
  expiresIn: number;
  user: Me;
}

export interface Profile {
  id: string;
  username: string;
  email: string;
  displayName: string;
  bio: string | null;
  avatar: string;
  roles: Role[];
  onboarded: boolean;
  memberSince: string;
}

export interface NotificationPrefs {
  planReminder: boolean;
  planMinute: number;
  focusReminder: boolean;
  habitReminder: boolean;
  learningReminder: boolean;
  learningMinute: number;
  reviewReminder: boolean;
  reviewMinute: number;
  weeklyReminder: boolean;
  weeklyDay: number;
  weeklyMinute: number;
  hourlyCheckin: boolean;
  maxPerDay: number;
  browserPush: boolean;
  quietEnabled: boolean;
  quietStartMinute: number;
  quietEndMinute: number;
  remindersPausedUntil: string | null;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  createdAt: string;
}

// ---------------------------------------------------------------- goals & planning

export type GoalLevel = "VISION" | "LONG_TERM" | "YEARLY" | "QUARTERLY" | "MONTHLY" | "WEEKLY";
export type GoalStatus = "ACTIVE" | "PAUSED" | "COMPLETED" | "DROPPED" | "ARCHIVED";
export type GoalCategory = "CAREER" | "LEARNING" | "HEALTH" | "RELATIONSHIPS" | "FINANCE" | "SPIRITUAL" | "PERSONAL" | "OTHER";
export type Pace = "NO_DEADLINE" | "AHEAD" | "ON_TRACK" | "BEHIND" | "OVERDUE" | "DONE";

export interface Goal {
  id: string;
  parentId: string | null;
  level: GoalLevel;
  title: string;
  description: string | null;
  why: string | null;
  successCriteria: string | null;
  /** WOOP: the most likely obstacle and the if-then plan for it. */
  obstacle: string | null;
  ifThenPlan: string | null;
  /** Autonomy check: OWN (would pursue it even if nobody knew), MIXED, EXTERNAL. */
  motivationType: "OWN" | "MIXED" | "EXTERNAL" | null;
  category: GoalCategory;
  status: GoalStatus;
  priority: number;
  difficulty: number;
  startDate: string | null;
  targetDate: string | null;
  estimatedHours: number | null;
  manualProgress: number | null;
  completedAt: string | null;
  createdAt: string;
  progress: number;
  milestonesDone: number;
  milestonesTotal: number;
  tasksDone: number;
  tasksTotal: number;
  focusMinutes: number;
  pace: Pace;
  daysLeft: number | null;
  dependsOn: string[];
  blocked: boolean;
  childCount: number;
  children?: Goal[];
}

export interface GoalBrief {
  id: string;
  title: string;
  level: GoalLevel;
  status: GoalStatus;
  progress: number;
}

export interface Milestone {
  id: string;
  title: string;
  dueDate: string | null;
  doneAt: string | null;
  sortOrder: number;
}

export interface GoalDetail extends Goal {
  milestones: Milestone[];
  parent: GoalBrief | null;
  dependencies: GoalBrief[];
  tasks: Pick<Task, "id" | "title" | "status" | "priority" | "dueDate" | "scheduledDate" | "milestoneId" | "estimateMinutes">[];
  habits: { id: string; title: string; kind: HabitKind; status: string }[];
  learningPaths: { id: string; title: string; status: string }[];
  reviews: { id: string; progress: number; stillRelevant: boolean; note: string | null; createdAt: string }[];
}

export interface GoalList {
  goals: Goal[];
  activeTopLevel: number;
  focusHint: string | null;
}

export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE" | "SKIPPED" | "CANCELLED";

export interface Task {
  id: string;
  title: string;
  notes: string | null;
  status: TaskStatus;
  priority: number;
  estimateMinutes: number | null;
  dueDate: string | null;
  scheduledDate: string | null;
  completedAt: string | null;
  goalId: string | null;
  goalTitle: string | null;
  milestoneId: string | null;
  categoryId: string | null;
  categoryLabel: string | null;
  categoryColor: string | null;
  focusMinutes: number;
  createdAt: string;
}

export interface DailyPlan {
  id: string;
  date: string;
  mainOutcome: string | null;
  priority1TaskId: string | null;
  priority2TaskId: string | null;
  priority3TaskId: string | null;
  plannedFocusMinutes: number;
  restNote: string | null;
  intention: string | null;
  committedAt: string | null;
  source: "USER" | "DRAFT";
  updatedAt: string;
}

export type BlockKind = "TASK" | "FOCUS" | "HABIT" | "LEARNING" | "BREAK" | "REST" | "PERSONAL" | "UNAVAILABLE";
export type BlockStatus = "PLANNED" | "STARTED" | "DONE" | "PARTLY" | "SKIPPED" | "RESCHEDULED" | "UNAVAILABLE";

export interface TimeBlock {
  id: string;
  date: string;
  startMinute: number;
  endMinute: number;
  kind: BlockKind;
  label: string;
  taskId: string | null;
  taskTitle: string | null;
  status: BlockStatus;
  reviewNote: string | null;
}

export interface PlanDay {
  date: string;
  plan: DailyPlan | null;
  priorities: Task[];
  blocks: TimeBlock[];
  scheduledTasks: Task[];
  focusDoneMinutes: number;
  yesterdayImprove: string | null;
  warnings: string[];
  /** Personal planning-fallacy multiplier (median actual/estimate of finished tasks); null until 3 samples. */
  estimate: { samples: number; multiplier: number | null };
}

export interface PlanNow {
  minute: number;
  current: TimeBlock | null;
  next: TimeBlock | null;
  needsReview: TimeBlock[];
}

// ---------------------------------------------------------------- focus & distractions

export type FocusStatus = "RUNNING" | "PAUSED" | "COMPLETED" | "ABANDONED";

export interface FocusSession {
  id: string;
  taskId: string | null;
  taskTitle: string | null;
  goalId: string | null;
  goalTitle: string | null;
  intention: string;
  mode: "TIMER" | "OPEN";
  plannedSeconds: number | null;
  breakSeconds: number;
  status: FocusStatus;
  startedAt: string;
  pausedAt: string | null;
  pausedSeconds: number;
  pauseCount: number;
  endedAt: string | null;
  focusedSeconds: number | null;
  localDate: string;
  outcome: "YES" | "PARTLY" | "NO" | null;
  quality: number | null;
  energy: number | null;
  reviewNote: string | null;
  sound: string;
  ritualDone: boolean;
  depth: "DEEP" | "SHALLOW";
  /** "Park it": where the user stopped and the next step. */
  parkNote: string | null;
  interruptions: number;
  // timing computed by the server at serverNow
  serverNow?: string;
  elapsedSeconds?: number;
  remainingSeconds?: number | null;
  endsAt?: string | null;
  timeUp?: boolean;
  distractions?: DistractionEvent[];
}

export interface DistractionCategory {
  code: string;
  label: string;
  source: "INTERNAL" | "EXTERNAL";
}

export interface DistractionEvent {
  id: string;
  category: string;
  label: string;
  triggerSource: "INTERNAL" | "EXTERNAL";
  actedOn: boolean;
  minutesLost: number;
  note: string | null;
  source?: "MANUAL" | "EXTENSION";
  sessionId?: string | null;
  occurredAt: string;
}

export interface DailyPoint {
  date: string;
  minutes?: number;
  sessions?: number;
  count?: number;
}

export interface FocusStats {
  totalMinutes: number;
  completed: number;
  abandoned: number;
  avgMinutes: number;
  longestMinutes: number;
  daysWithFocus: number;
  avgQuality: number | null;
  outcomeYes: number;
  outcomePartly: number;
  outcomeNo: number;
  days: number;
  from: string;
  to: string;
  interruptions: number;
  interruptionsPerHour: number;
  completionRate: number | null;
  consistency: number;
  daily: DailyPoint[];
  byHour: { hour: number; minutes: number; sessions: number; quality: number | null }[];
  bestHour: number | null;
  topDistractions: { category: string; label: string; count: number; minutesLost: number }[];
  weekly: { week: string; minutes: number }[];
  deepMinutes: number;
  shallowMinutes: number;
  ritualSessions: number;
  qualityWithRitual: number | null;
  qualityWithoutRitual: number | null;
  note: string;
}

export interface ResumeHint {
  id: string;
  intention: string;
  parkNote: string;
  endedAt: string;
  taskTitle: string | null;
  taskId: string | null;
}

export interface DistractionItem {
  id: string;
  kind: "WEBSITE" | "APP" | "ACTIVITY";
  pattern: string;
  label: string | null;
  rule: "FOCUS_BLOCK" | "SCHEDULE" | "ALWAYS" | "LIMIT" | "WARN";
  dailyLimitMinutes: number | null;
  allowInBreaks: boolean;
  enabled: boolean;
  createdAt: string;
  enforcement: "EXTENSION" | "AWARENESS_ONLY";
}

export interface FocusSchedule {
  id: string;
  label: string;
  daysMask: number;
  startMinute: number;
  endMinute: number;
  strict: boolean;
  enabled: boolean;
}

export interface DistractionStats {
  total: number;
  internal: number;
  external: number;
  actedOn: number;
  minutesLost: number;
  duringFocus: number;
  from: string;
  to: string;
  byCategory: { category: string; label: string; count: number; minutesLost: number; actedOn: number }[];
  byHour: { hour: number; count: number }[];
  daily: DailyPoint[];
  recent: DistractionEvent[];
  siteUsage: { pattern: string; minutes: number; blockedAttempts: number }[];
}

export interface ExtensionToken {
  id: string;
  label: string;
  scope: string;
  createdAt: string;
  lastUsedAt: string | null;
}

// ---------------------------------------------------------------- habits & behaviour

export type HabitKind = "BUILD" | "REDUCE";
export type HabitLogStatus = "DONE" | "PARTIAL" | "SKIPPED" | "MISSED" | "RESCHEDULED" | "SLIP";
export type MissReason = "NO_PROMPT" | "TOO_HARD" | "LOW_MOTIVATION" | "NO_TIME" | "UNWELL" | "OTHER";

export interface HabitStats {
  windowDays: number;
  scheduled: number;
  kept: number;
  consistency: number;
  recoveries: number;
  misses: number;
  recoveryRate: number | null;
  currentRun: number;
  bestRun: number;
  totalDone: number;
}

export interface Habit {
  id: string;
  kind: HabitKind;
  title: string;
  identityStatement: string | null;
  cue: string | null;
  /** Implementation intention "where". */
  location: string | null;
  /** Temptation bundling: something enjoyable paired with the habit. */
  pairWith: string | null;
  obstacle: string | null;
  stackAfterHabitId: string | null;
  stackAfterTitle: string | null;
  currentBehavior: string | null;
  desiredBehavior: string | null;
  motivation: string | null;
  environment: string | null;
  minimumAction: string | null;
  fullAction: string | null;
  reward: string | null;
  recoveryPlan: string | null;
  difficulty: number;
  schedule: "DAILY" | "SPECIFIC_DAYS" | "WEEKLY_TIMES";
  daysMask: number;
  timesPerWeek: number | null;
  targetMinutes: number | null;
  preferredMinute: number | null;
  reminderEnabled: boolean;
  goalId: string | null;
  goalTitle: string | null;
  categoryId: string | null;
  status: "ACTIVE" | "PAUSED" | "ARCHIVED";
  startDate: string;
  createdAt: string;
  behaviorPlanId: string | null;
  // list extras
  dueToday?: boolean;
  todayStatus?: HabitLogStatus | null;
  yesterdayStatus?: HabitLogStatus | null;
  missedYesterday?: boolean;
  stats?: HabitStats;
  last7?: { date: string; status: HabitLogStatus | null }[];
}

export interface HabitDetail extends Habit {
  stats30: HabitStats;
  stats90: HabitStats;
  logs: { date: string; status: HabitLogStatus; minutes: number | null; rescheduledTo: string | null; note: string | null; loggedMinute: number | null }[];
  weekly: { week: string; done: number; partial: number; missed: number }[];
  bestMinute: number | null;
  missNotes: { date: string; status: string; note: string }[];
  stackedAfter: { id: string; title: string }[];
  repetitions: number;
  /** MODEL estimate 0-100 (1 - e^(-reps/22)); not a measurement. */
  strengthModel: number;
  automaticityChecks: { score: number; repetitions: number; checkedAt: string }[];
  missReasons: { reason: MissReason; count: number }[];
  troubleshoot: string | null;
  message?: string;
}

export interface HabitList {
  date: string;
  habits: Habit[];
  dueToday: number;
  doneToday: number;
  activeCount: number;
  capHint: string | null;
}

export interface BehaviorPlan {
  id: string;
  habitId: string | null;
  habitTitle: string | null;
  behavior: string;
  whenItHappens: string | null;
  rewardObtained: string | null;
  underlyingNeed: string | null;
  /** The four inverted laws: hide the cue, reframe, friction up, add a consequence. */
  hideCue: string | null;
  reframe: string | null;
  frictionUp: string | null;
  frictionDown: string | null;
  consequence: string | null;
  target: string | null;
  dailyLimitMinutes: number | null;
  baselineMinutes: number | null;
  severity: number;
  supportSuggested: boolean;
  step: number;
  status: string;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
  urgesResisted7d?: number;
  slips7d?: number;
  minutes7d?: number;
}

export interface BehaviorPlanDetail extends BehaviorPlan {
  steps: { step: number; title: string; hint: string }[];
  triggers: { id: string; kind: string; description: string; uses: number }[];
  replacements: { id: string; description: string; triedCount: number; helpedCount: number }[];
  /** One-time actions (commitment devices), ticked once. */
  actions: { id: string; description: string; doneAt: string | null }[];
  events: { id: string; resisted: boolean; minutes: number; feeling: string | null; note: string | null; occurredAt: string; localDate: string; trigger: string | null; replacement: string | null }[];
  insights: {
    events: number;
    resisted: number;
    slips: number;
    avgSlipMinutes: number;
    resistRate: number | null;
    byHour: { hour: number; count: number }[];
    byFeeling: { feeling: string; count: number }[];
    dailyMinutes: { date: string; minutes: number; resisted: number }[];
    bestReplacement: { description: string; helpedCount: number; triedCount: number } | null;
  };
  supportMessage: string | null;
  message?: string;
}

// ---------------------------------------------------------------- time

export interface ActivityCategory {
  id: string;
  code: string;
  label: string;
  kind: string;
  color: string;
  system: boolean;
}

export interface TimeEntry {
  id: string;
  categoryId: string;
  categoryLabel: string;
  categoryKind: string;
  categoryColor: string;
  taskId: string | null;
  taskTitle: string | null;
  focusSessionId: string | null;
  description: string | null;
  startedAt: string;
  endedAt: string | null;
  source: "MANUAL" | "TIMER" | "FOCUS";
  valueRating: "MEANINGFUL" | "NEUTRAL" | "UNNECESSARY" | null;
  serverNow?: string;
}

export interface TimeAudit {
  id: string;
  period: "DAY" | "WEEK";
  periodStart: string;
  whereItWent: string | null;
  meaningful: string | null;
  unnecessary: string | null;
  changeNext: string | null;
  updatedAt: string;
}

export interface DayReport {
  date: string;
  dayMinutes: number;
  trackedMinutes: number;
  untrackedMinutes: number;
  byCategory: { categoryId: string; label: string; kind: string; color: string; minutes: number }[];
  byKind: Record<string, number>;
  byValue: Record<string, number>;
  sleepMinutes: number;
  entertainmentMinutes: number;
  learningMinutes: number;
  productiveMinutes: number;
  focusMinutes: number;
  interruptionMinutes: number;
  entries: TimeEntry[];
  audit: TimeAudit | null;
}

export interface WeekReport {
  weekStart: string;
  days: Omit<DayReport, "entries" | "audit">[];
  byKind: Record<string, number>;
  trackedMinutes: number;
  focusMinutes: number;
  audit: TimeAudit | null;
}

// ---------------------------------------------------------------- academy

export interface SkillTrack {
  code: string;
  title: string;
  summary: string;
  category: string;
  prerequisites: string | null;
  estHours: number;
  moduleCount?: number;
  content?: { modules: { title: string; summary: string; level: number; checks: string[]; items: { kind: string; title: string; detail?: string; estMinutes?: number; resourceName?: string; resourceUrl?: string }[] }[] };
}

export type ItemKind = "LESSON" | "EXERCISE" | "PROJECT" | "PRACTICE" | "READING";

export interface LearningItem {
  id: string;
  seq: number;
  kind: ItemKind;
  title: string;
  detail: string | null;
  resourceUrl: string | null;
  resourceName: string | null;
  estMinutes: number | null;
  status: "TODO" | "DOING" | "DONE" | "SKIPPED";
  evidence: string | null;
  completedAt: string | null;
}

export interface LearningModule {
  id: string;
  seq: number;
  title: string;
  summary: string | null;
  level: number;
  checks: string[];
  status: "TODO" | "DOING" | "DONE" | "MASTERED";
  bestScore: number | null;
  assessments: number;
  items: LearningItem[];
}

export interface NextStep {
  id?: string;
  moduleId?: string;
  kind?: ItemKind;
  title: string;
  moduleTitle: string;
  action: "CONTINUE" | "ASSESS" | "START";
}

export interface LearningPathSummary {
  id: string;
  trackCode: string | null;
  goalId: string | null;
  title: string;
  why: string | null;
  currentLevel: number;
  targetLevel: number;
  weeklyMinutes: number;
  status: "ACTIVE" | "PAUSED" | "COMPLETED" | "ARCHIVED";
  createdAt: string;
  itemsTotal: number;
  itemsDone: number;
  modulesTotal: number;
  modulesMastered: number;
  minutesThisWeek: number;
  next: NextStep | null;
}

export interface LearningPath extends Omit<LearningPathSummary, "itemsTotal" | "itemsDone" | "modulesTotal" | "modulesMastered" | "minutesThisWeek"> {
  trackTitle: string | null;
  goalTitle: string | null;
  levelNames: string[];
  modules: LearningModule[];
  stats: {
    totalMinutes: number;
    last7Minutes: number;
    passiveMinutes: number;
    sessions: number;
    activeShare: number | null;
    weekly: { week: string; minutes: number }[];
    struggles: { text: string; date: string }[];
    hint: string | null;
  };
  sessions: { id: string; activity: string; target: string | null; minutes: number; whatLearned: string | null; struggledWith: string | null; difficulty: number | null; localDate: string; itemTitle: string | null }[];
  assessmentHistory: { id: string; kind: string; score: number; notes: string | null; takenAt: string; moduleTitle: string | null }[];
  result?: { score: number; mastered: boolean; message: string };
}

// ---------------------------------------------------------------- reflection

export interface JournalEntry {
  id: string;
  date: string;
  kind: "DAILY_REVIEW" | "FREE";
  accomplished: string | null;
  learned: string | null;
  lostTime: string | null;
  distractedBy: string | null;
  habitsNote: string | null;
  improve: string | null;
  grateful: string | null;
  body: string | null;
  mood: number | null;
  energy: number | null;
  highlightDone: "YES" | "PARTLY" | "NO" | null;
  createdAt: string;
  updatedAt: string;
}

export interface LearningReview {
  id: string;
  round: number;
  dueDate: string;
  moduleId: string;
  moduleTitle: string;
  checks?: string[];
  pathId: string;
  pathTitle: string;
}

export interface LearningReviews {
  due: LearningReview[];
  upcoming: LearningReview[];
  note: string;
}

export interface WeeklyDecision {
  type: "HABIT" | "GOAL";
  id: string;
  title: string;
  decision: "KEEP" | "SHRINK" | "PAUSE" | "DROP";
}

export interface DailyReview {
  date: string;
  entry: JournalEntry | null;
  summary: {
    tasksDone: string[];
    focusMinutes: number;
    focusSessions: number;
    habitsDone: { title: string; status: string }[];
    distractions: { label: string; count: number }[];
    learningMinutes: number;
    plan: { mainOutcome: string | null; plannedFocusMinutes: number } | null;
  };
}

export interface WeekNumbers {
  from: string;
  to: string;
  focusMinutes: number;
  focusSessions: number;
  avgFocusMinutes: number;
  deepMinutes: number;
  highlightsDone: number;
  tasksDone: number;
  learningMinutes: number;
  distractions: number;
  topDistractions: { label: string; count: number }[];
  habitDone: number;
  habitPartial: number;
  habitMissed: number;
  habitConsistency: number | null;
  milestonesDone: { title: string; goal: string }[];
  timeByKind: { kind: string; minutes: number }[];
  previous?: WeekNumbers;
  delta?: Record<string, number | null>;
}

export interface WeeklyReview {
  weekStart: string;
  numbers: WeekNumbers;
  review: { id: string; weekStart: string; wins: string | null; challenges: string | null; lessons: string | null; nextFocus: string | null; snapshot: WeekNumbers | null; decisions: WeeklyDecision[]; selfRating: number | null; updatedAt: string } | null;
  identityEvidence: { identity: string; title: string; evidence: number }[];
  habits: { id: string; title: string; kind: HabitKind; consistency: number; recoveryRate: number | null; scheduled: number }[];
  goals: { id: string; title: string; level: GoalLevel; targetDate: string | null }[];
}

// ---------------------------------------------------------------- coach

export interface Recommendation {
  id: string;
  kind: string;
  title: string;
  body: string;
  observation: string;
  reason: string;
  actionLink: string | null;
  source: "RULES" | "AI";
  status: "PENDING" | "ACCEPTED" | "DISMISSED" | "DONE";
  createdAt: string;
  decidedAt: string | null;
}

export interface CoachStatus {
  configured: boolean;
  provider: string;
  model: string | null;
  available: boolean;
  lastError: string | null;
  userEnabled: boolean;
  entitled: boolean;
  mode: "AI" | "RULES";
  historyEnabled: boolean;
}

export interface ChatReply {
  conversationId: string | null;
  reply: string;
  mode: "AI" | "RULES";
  intent: string;
  actions: { label: string; link: string }[];
  supportSuggested: boolean;
  saved: boolean;
}

export interface Experiment {
  id: string;
  title: string;
  hypothesis: string | null;
  action: string;
  metric: "FOCUS_MINUTES" | "INTERRUPTIONS" | "HABIT_CONSISTENCY" | "ENTERTAINMENT_MINUTES" | "LEARNING_MINUTES";
  startDate: string;
  endDate: string;
  baseline: number | null;
  result: number | null;
  helped: boolean | null;
  status: "RUNNING" | "FINISHED" | "ABANDONED";
  note: string | null;
  createdAt: string;
  current?: number | null;
}

// ---------------------------------------------------------------- growth, groups, billing

export interface Growth {
  enabled: boolean;
  xp: number;
  level: number;
  levelStartXp: number;
  nextLevelXp: number;
  xpThisWeek: number;
  xpByKind: { kind: string; xp: number }[];
  achievements: { code: string; title: string; description: string; icon: string; earnedAt: string | null }[];
  garden: { type: "HABIT" | "SKILL"; id: string; title: string; stage: number; repetitions?: number; consistency?: number; watered?: boolean; itemsDone?: number; modulesMastered?: number }[];
  personalBests: { longestFocusMinutes: number; bestFocusDayMinutes: number; bestFocusWeekMinutes: number; totalFocusHours: number; habitRepetitions: number };
  weeklyChallenge: { title: string; target: number; progress: number; basis: string };
  note: string;
}

export interface GroupSummary {
  id: string;
  name: string;
  description: string | null;
  role: "OWNER" | "MEMBER";
  members: number;
  maxMembers: number;
  createdAt: string;
}

export interface GroupDetail {
  id: string;
  name: string;
  description: string | null;
  maxMembers: number;
  createdAt: string;
  inviteCode: string | null;
  isOwner: boolean;
  members: { displayName: string; avatar: string; role: string; joinedAt: string; isMe: boolean; shareFocus: boolean; shareHabits: boolean; shareLearning: boolean; focusMinutesThisWeek: number | null; habitDaysThisWeek: number | null; learningMinutesThisWeek: number | null }[];
  posts: { id: string; kind: string; body: string; createdAt: string; author: string; mine: boolean }[];
  challenges: { id: string; title: string; metric: string; target: number; startDate: string; endDate: string; participants: number; joined: boolean; groupProgress: number; myProgress: number | null }[];
  privacy: string;
}

export interface BillingMe {
  plan: "FREE" | "PREMIUM" | "PRO" | "TEAM";
  features: string[];
  subscription: { plan: string; status: string; provider: string; startedAt: string; renewsAt: string | null } | null;
  billingLive: boolean;
}

export interface PlanInfo {
  code: string;
  name: string;
  description: string;
  features: string[];
}

// ---------------------------------------------------------------- dashboard

export interface Dashboard {
  date: string;
  mode: "SIMPLE" | "ADVANCED";
  name: string | null;
  plan: DailyPlan | null;
  priorities: Task[];
  focusDoneMinutes: number;
  now: PlanNow;
  liveFocus: FocusSession | null;
  runningTimer: TimeEntry | null;
  habits: { due: number; done: number; items: { id: string; title: string; kind: HabitKind; status: string; minimumAction: string }[] };
  learning: LearningPathSummary[];
  timeToday: { byKind: Record<string, number>; trackedMinutes: number; untrackedMinutes: number };
  weekFocusMinutes: number;
  weekFocusDaily: DailyPoint[];
  recommendation: Recommendation | null;
  unreadNotifications: number;
  goals: { id: string; title: string; progress: number; pace: Pace; level: GoalLevel }[];
  vision: string | null;
  growth?: { xp: number; level: number; levelStartXp: number; nextLevelXp: number };
  eveningReviewDone: boolean;
  reviewsDue: number;
  resumeHint: ResumeHint | null;
}
