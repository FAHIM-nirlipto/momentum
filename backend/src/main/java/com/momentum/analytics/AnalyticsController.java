package com.momentum.analytics;

import com.momentum.academy.AcademyService;
import com.momentum.billing.BillingService;
import com.momentum.billing.Entitlements;
import com.momentum.coach.CoachService;
import com.momentum.common.ApiResponse;
import com.momentum.common.Db;
import com.momentum.focus.FocusService;
import com.momentum.goal.GoalService;
import com.momentum.habit.HabitService;
import com.momentum.planning.PlanService;
import com.momentum.security.CurrentUser;
import com.momentum.time.TimeService;
import com.momentum.user.domain.UserSettings;
import com.momentum.user.service.SettingsService;
import com.momentum.distraction.DistractionService;
import com.momentum.growth.XpService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.TemporalAdjusters;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Dashboard and growth analytics. No composite "productivity score": every number is a plain, explainable measure
 * (minutes, counts, share of scheduled days), and time spent inside the app is never counted as progress.
 */
@RestController
@RequestMapping("/api/v1")
public class AnalyticsController {

    private final JdbcTemplate jdbc;
    private final SettingsService settings;
    private final FocusService focus;
    private final HabitService habits;
    private final GoalService goals;
    private final PlanService plans;
    private final TimeService time;
    private final AcademyService academy;
    private final DistractionService distractions;
    private final CoachService coach;
    private final BillingService billing;

    public AnalyticsController(JdbcTemplate jdbc, SettingsService settings, FocusService focus, HabitService habits, GoalService goals,
                               PlanService plans, TimeService time, AcademyService academy, DistractionService distractions,
                               CoachService coach, BillingService billing) {
        this.jdbc = jdbc;
        this.settings = settings;
        this.focus = focus;
        this.habits = habits;
        this.goals = goals;
        this.plans = plans;
        this.time = time;
        this.academy = academy;
        this.distractions = distractions;
        this.coach = coach;
        this.billing = billing;
    }

    @GetMapping("/dashboard")
    @Transactional
    @SuppressWarnings("unchecked")
    public ApiResponse<Map<String, Object>> dashboard() {
        String uid = CurrentUser.requireId();
        UserSettings s = settings.entity(uid);
        LocalDate today = settings.today(uid);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("date", today);
        out.put("mode", s.getDashboardMode());
        out.put("name", Db.one(jdbc, "SELECT display_name AS n FROM user_profiles WHERE user_id = ?", uid).map(r -> r.get("n")).orElse(null));
        Map<String, Object> day = plans.day(uid, today);
        out.put("plan", day.get("plan"));
        out.put("priorities", day.get("priorities"));
        out.put("focusDoneMinutes", day.get("focusDoneMinutes"));
        out.put("now", plans.now(uid));
        out.put("liveFocus", focus.current(uid));
        out.put("runningTimer", time.running(uid));
        Map<String, Object> h = habits.list(uid, false);
        out.put("habits", Map.of("due", h.get("dueToday"), "done", h.get("doneToday"),
                "items", ((List<Map<String, Object>>) h.get("habits")).stream().filter(x -> Boolean.TRUE.equals(x.get("dueToday")))
                        .map(x -> Map.of("id", x.get("id"), "title", x.get("title"), "kind", x.get("kind"),
                                "status", x.get("todayStatus") == null ? "" : x.get("todayStatus"),
                                "minimumAction", x.get("minimumAction") == null ? "" : x.get("minimumAction"))).toList()));
        out.put("learning", academy.paths(uid).stream().filter(p -> "ACTIVE".equals(p.get("status"))).limit(2).toList());
        out.put("reviewsDue", Db.count(jdbc, "SELECT count(*) FROM learning_reviews WHERE user_id = ? AND done_at IS NULL AND due_date <= ?", uid, today));
        out.put("resumeHint", focus.resumeHint(uid, null));
        Map<String, Object> rep = time.dayReport(uid, today);
        out.put("timeToday", Map.of("byKind", rep.get("byKind"), "trackedMinutes", rep.get("trackedMinutes"), "untrackedMinutes", rep.get("untrackedMinutes")));
        LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        out.put("weekFocusMinutes", Db.count(jdbc, "SELECT coalesce(sum(focused_seconds),0) / 60 FROM focus_sessions WHERE user_id = ? AND local_date >= ? AND status IN ('COMPLETED','ABANDONED')",
                uid, monday));
        out.put("weekFocusDaily", Db.list(jdbc, """
                SELECT d::date AS date, coalesce(sum(f.focused_seconds),0) / 60 AS minutes FROM generate_series(?::date, ?::date, interval '1 day') d
                LEFT JOIN focus_sessions f ON f.local_date = d::date AND f.user_id = ? AND f.status IN ('COMPLETED','ABANDONED') GROUP BY d ORDER BY d""",
                monday, monday.plusDays(6), uid));
        List<Map<String, Object>> recs = coach.refresh(uid);
        out.put("recommendation", recs.stream().filter(r -> "PENDING".equals(r.get("status"))).findFirst().orElse(null));
        out.put("unreadNotifications", Db.count(jdbc, """
                SELECT count(*) FROM notifications WHERE user_id = ? AND read_at IS NULL AND dismissed_at IS NULL
                  AND (snoozed_until IS NULL OR snoozed_until <= now())""", uid));
        Map<String, Object> g = goals.list(uid, false);
        out.put("goals", ((List<Map<String, Object>>) g.get("goals")).stream().filter(x -> "ACTIVE".equals(x.get("status")) && !"VISION".equals(x.get("level")))
                .limit(4).map(x -> Map.of("id", x.get("id"), "title", x.get("title"), "progress", x.get("progress"), "pace", x.get("pace"), "level", x.get("level"))).toList());
        out.put("vision", ((List<Map<String, Object>>) g.get("goals")).stream().filter(x -> "VISION".equals(x.get("level")) && "ACTIVE".equals(x.get("status")))
                .map(x -> x.get("title")).findFirst().orElse(null));
        if (s.isGamificationEnabled()) {
            long xp = Db.count(jdbc, "SELECT coalesce(sum(xp),0) FROM xp_events WHERE user_id = ?", uid);
            int level = XpService.level(xp);
            out.put("growth", Map.of("xp", xp, "level", level, "levelStartXp", XpService.xpForLevel(level), "nextLevelXp", XpService.xpForLevel(level + 1)));
        }
        out.put("eveningReviewDone", Db.count(jdbc, "SELECT count(*) FROM journal_entries WHERE user_id = ? AND entry_date = ? AND kind = 'DAILY_REVIEW'", uid, today) > 0);
        return ApiResponse.of(out);
    }

    @GetMapping("/analytics/overview")
    @Transactional(readOnly = true)
    public ApiResponse<Map<String, Object>> overview(@RequestParam(defaultValue = "30") int days) {
        String uid = CurrentUser.requireId();
        int d = Math.max(7, Math.min(days, 365));
        if (d > 30) {
            billing.require(uid, Entitlements.Feature.ADVANCED_ANALYTICS, "Ranges longer than 30 days are part of Premium analytics.");
        }
        LocalDate today = settings.today(uid);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("days", d);
        out.put("focus", focus.stats(uid, d));
        out.put("habits", habits.analytics(uid, d));
        out.put("distractions", distractions.stats(uid, d));
        out.put("learning", academy.analytics(uid, d));
        out.put("timeByKind", Db.list(jdbc, """
                SELECT c.kind, c.label, c.color, sum(extract(epoch FROM (e.ended_at - e.started_at)))::bigint / 60 AS minutes
                FROM time_entries e JOIN activity_categories c ON c.id = e.category_id
                WHERE e.user_id = ? AND e.ended_at IS NOT NULL AND (e.started_at AT TIME ZONE ?)::date BETWEEN ? AND ?
                GROUP BY c.kind, c.label, c.color ORDER BY 4 DESC""", uid, settings.zone(uid).getId(), today.minusDays(d - 1L), today));
        out.put("goals", goals.list(uid, false).get("goals"));
        out.put("tasksDone", Db.list(jdbc, """
                SELECT d::date AS date, count(t.id) AS count FROM generate_series(?::date, ?::date, interval '1 day') d
                LEFT JOIN tasks t ON t.user_id = ? AND t.status = 'DONE' AND (t.completed_at AT TIME ZONE ?)::date = d::date GROUP BY d ORDER BY d""",
                today.minusDays(d - 1L), today, uid, settings.zone(uid).getId()));
        out.put("explanation", "All figures come from what you recorded. Focus minutes are time inside sessions (not proof of attention). "
                + "Habit consistency is the share of scheduled days kept. There is no combined score on purpose.");
        return ApiResponse.of(out);
    }

    /** Monthly growth report (Premium): month totals vs the previous month. */
    @GetMapping("/analytics/monthly")
    @Transactional(readOnly = true)
    public ApiResponse<Map<String, Object>> monthly(@RequestParam(required = false) String month) {
        String uid = CurrentUser.requireId();
        billing.require(uid, Entitlements.Feature.ADVANCED_ANALYTICS, "The monthly growth report is part of Premium analytics.");
        YearMonth ym = month == null ? YearMonth.from(settings.today(uid)) : YearMonth.parse(month);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("month", ym.toString());
        out.put("current", monthNumbers(uid, ym));
        out.put("previous", monthNumbers(uid, ym.minusMonths(1)));
        out.put("goalsCompleted", Db.list(jdbc, """
                SELECT title, level, completed_at AS "completedAt" FROM goals WHERE user_id = ? AND status = 'COMPLETED'
                  AND (completed_at AT TIME ZONE ?)::date BETWEEN ? AND ?""", uid, settings.zone(uid).getId(), ym.atDay(1), ym.atEndOfMonth()));
        out.put("modulesMastered", Db.list(jdbc, """
                SELECT m.title, p.title AS path, max(a.taken_at) AS "at" FROM assessments a JOIN learning_modules m ON m.id = a.module_id
                JOIN learning_paths p ON p.id = a.path_id WHERE a.user_id = ? AND m.status = 'MASTERED'
                  AND (a.taken_at AT TIME ZONE ?)::date BETWEEN ? AND ? GROUP BY m.title, p.title""", uid, settings.zone(uid).getId(), ym.atDay(1), ym.atEndOfMonth()));
        return ApiResponse.of(out);
    }

    private Map<String, Object> monthNumbers(String uid, YearMonth ym) {
        LocalDate from = ym.atDay(1);
        LocalDate to = ym.atEndOfMonth();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("focusMinutes", Db.count(jdbc, "SELECT coalesce(sum(focused_seconds),0) / 60 FROM focus_sessions WHERE user_id = ? AND local_date BETWEEN ? AND ? AND status IN ('COMPLETED','ABANDONED')", uid, from, to));
        m.put("focusSessions", Db.count(jdbc, "SELECT count(*) FROM focus_sessions WHERE user_id = ? AND local_date BETWEEN ? AND ? AND status = 'COMPLETED'", uid, from, to));
        m.put("habitDone", Db.count(jdbc, "SELECT count(*) FROM habit_logs WHERE user_id = ? AND log_date BETWEEN ? AND ? AND status IN ('DONE','PARTIAL')", uid, from, to));
        m.put("habitMissed", Db.count(jdbc, "SELECT count(*) FROM habit_logs WHERE user_id = ? AND log_date BETWEEN ? AND ? AND status IN ('MISSED','SLIP')", uid, from, to));
        m.put("learningMinutes", Db.count(jdbc, "SELECT coalesce(sum(minutes),0) FROM learning_sessions WHERE user_id = ? AND local_date BETWEEN ? AND ?", uid, from, to));
        m.put("tasksDone", Db.count(jdbc, "SELECT count(*) FROM tasks WHERE user_id = ? AND status = 'DONE' AND (completed_at AT TIME ZONE ?)::date BETWEEN ? AND ?",
                uid, settings.zone(uid).getId(), from, to));
        m.put("distractions", Db.count(jdbc, "SELECT count(*) FROM distraction_events WHERE user_id = ? AND local_date BETWEEN ? AND ?", uid, from, to));
        m.put("journalDays", Db.count(jdbc, "SELECT count(DISTINCT entry_date) FROM journal_entries WHERE user_id = ? AND entry_date BETWEEN ? AND ?", uid, from, to));
        return m;
    }
}
