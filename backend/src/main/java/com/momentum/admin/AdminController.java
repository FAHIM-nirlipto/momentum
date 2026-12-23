package com.momentum.admin;

import com.momentum.billing.BillingService;
import com.momentum.common.ApiResponse;
import com.momentum.common.Db;
import com.momentum.common.audit.AuditService;
import com.momentum.common.error.ApiException;
import com.momentum.identity.repository.UserSessionRepository;
import com.momentum.security.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Admin: aggregate product metrics, account status and plan management, audit log. Admins never see private
 * content (goals, journals, habits, distractions, coach chats) - only counts and account metadata.
 */
@RestController
@RequestMapping("/api/v1/admin")
public class AdminController {

    private final JdbcTemplate jdbc;
    private final BillingService billing;
    private final AuditService audit;
    private final UserSessionRepository sessions;
    private final Clock clock;

    public AdminController(JdbcTemplate jdbc, BillingService billing, AuditService audit, UserSessionRepository sessions, Clock clock) {
        this.jdbc = jdbc;
        this.billing = billing;
        this.audit = audit;
        this.sessions = sessions;
        this.clock = clock;
    }

    public record StatusRequest(@NotBlank @Pattern(regexp = "ACTIVE|SUSPENDED|DEACTIVATED") String status, @Size(max = 500) String reason) {
    }

    public record PlanRequest(@NotBlank @Pattern(regexp = "FREE|PREMIUM|PRO|TEAM") String plan) {
    }

    static final int MIN_RATERS = 5;

    /** Product health metrics that measure real progress, not time in app. */
    @GetMapping("/dashboard")
    @Transactional(readOnly = true)
    public ApiResponse<Map<String, Object>> dashboard() {
        Map<String, Object> out = new LinkedHashMap<>();
        long users = Db.count(jdbc, "SELECT count(*) FROM users");
        out.put("users", users);
        out.put("newUsers7d", Db.count(jdbc, "SELECT count(*) FROM users WHERE created_at > now() - interval '7 days'"));
        out.put("weeklyActiveUsers", Db.count(jdbc, "SELECT count(DISTINCT user_id) FROM user_sessions WHERE last_used_at > now() - interval '7 days'"));
        long onboarded = Db.count(jdbc, "SELECT count(*) FROM users WHERE onboarded");
        out.put("onboardingCompletion", users == 0 ? null : Math.round(onboarded * 100.0 / users));
        long meaningful = Db.count(jdbc, """
                SELECT count(*) FROM users u WHERE EXISTS (SELECT 1 FROM focus_sessions f WHERE f.user_id = u.id AND f.status = 'COMPLETED')
                   OR EXISTS (SELECT 1 FROM habit_logs l WHERE l.user_id = u.id AND l.status IN ('DONE','PARTIAL'))
                   OR EXISTS (SELECT 1 FROM tasks t WHERE t.user_id = u.id AND t.status = 'DONE')""");
        out.put("firstMeaningfulAction", users == 0 ? null : Math.round(meaningful * 100.0 / users));
        Map<String, Object> f = Db.one(jdbc, """
                SELECT count(*) FILTER (WHERE status = 'COMPLETED') AS completed, count(*) FILTER (WHERE status = 'ABANDONED') AS abandoned
                FROM focus_sessions WHERE started_at > now() - interval '7 days'""").orElseThrow();
        long done = Db.longVal(f.get("completed"));
        long all = done + Db.longVal(f.get("abandoned"));
        out.put("focusSessions7d", done);
        out.put("focusCompletionRate", all == 0 ? null : Math.round(done * 100.0 / all));
        out.put("habitLogs7d", Db.count(jdbc, "SELECT count(*) FROM habit_logs WHERE created_at > now() - interval '7 days'"));
        out.put("milestonesDone30d", Db.count(jdbc, "SELECT count(*) FROM goal_milestones WHERE done_at > now() - interval '30 days'"));
        out.put("learningSessions7d", Db.count(jdbc, "SELECT count(*) FROM learning_sessions WHERE created_at > now() - interval '7 days'"));
        out.put("weeklyReviews30d", Db.count(jdbc, "SELECT count(*) FROM weekly_reviews WHERE created_at > now() - interval '30 days'"));
        // User-reported improvement: weekly self-rating 1-5 (3 = same as last week). Hidden below MIN_RATERS people
        // so a single user's answers can never be read off the dashboard.
        Map<String, Object> r = Db.one(jdbc, """
                SELECT count(DISTINCT user_id) AS raters, count(*) AS ratings, avg(self_rating) AS avg,
                  count(*) FILTER (WHERE self_rating >= 4) AS better FROM weekly_reviews
                WHERE self_rating IS NOT NULL AND updated_at > ?""", clock.instant().minus(java.time.Duration.ofDays(30))).orElseThrow();
        long raters = Db.longVal(r.get("raters"));
        long ratings = Db.longVal(r.get("ratings"));
        boolean shown = raters >= MIN_RATERS;
        Map<String, Object> improvement = new LinkedHashMap<>();
        improvement.put("raters30d", raters);
        improvement.put("average", shown ? Math.round(((Number) r.get("avg")).doubleValue() * 10) / 10.0 : null);
        improvement.put("feelingBetterPct", shown ? Math.round(Db.longVal(r.get("better")) * 100.0 / ratings) : null);
        improvement.put("minRaters", MIN_RATERS);
        out.put("userReportedImprovement", improvement);
        out.put("plans", Db.list(jdbc, "SELECT coalesce(s.plan, 'FREE') AS plan, count(*) AS users FROM users u LEFT JOIN subscriptions s ON s.user_id = u.id GROUP BY 1 ORDER BY 1"));
        out.put("signups", Db.list(jdbc, """
                SELECT d::date AS date, count(u.id) AS count FROM generate_series(current_date - 29, current_date, interval '1 day') d
                LEFT JOIN users u ON u.created_at::date = d::date GROUP BY d ORDER BY d"""));
        out.put("tracks", Db.count(jdbc, "SELECT count(*) FROM skill_tracks"));
        out.put("note", "Aggregate counts only. Private records are never visible to admins.");
        return ApiResponse.of(out);
    }

    @GetMapping("/users")
    @Transactional(readOnly = true)
    public ApiResponse<List<Map<String, Object>>> users(@RequestParam(defaultValue = "") String q) {
        String like = "%" + q.trim().toLowerCase() + "%";
        return ApiResponse.of(Db.list(jdbc, """
                SELECT u.id, u.username, u.email, u.account_status AS status, u.onboarded, u.created_at AS "createdAt",
                       u.last_login_at AS "lastLoginAt", coalesce(s.plan, 'FREE') AS plan,
                       (SELECT string_agg(role_name, ',' ORDER BY role_name) FROM user_roles r WHERE r.user_id = u.id) AS roles
                FROM users u LEFT JOIN subscriptions s ON s.user_id = u.id
                WHERE lower(u.username) LIKE ? OR u.email_normalized LIKE ? ORDER BY u.created_at DESC LIMIT 200""", like, like));
    }

    @PostMapping("/users/{id}/status")
    @Transactional
    public ApiResponse<Map<String, Object>> status(@PathVariable String id, @Valid @RequestBody StatusRequest r) {
        String admin = CurrentUser.requireId();
        if (admin.equals(id)) {
            throw ApiException.badRequest("You cannot change your own account status.");
        }
        if (Db.update(jdbc, "UPDATE users SET account_status = ?, status_reason = ?, updated_at = ? WHERE id = ?",
                r.status(), Db.blankToNull(r.reason()), clock.instant(), id) == 0) {
            throw ApiException.notFound("User");
        }
        if (!"ACTIVE".equals(r.status())) {
            sessions.revokeAllForUser(id, "ADMIN_" + r.status());
        }
        audit.record(admin, "ACCOUNT_STATUS", "USER", id, r.status());
        return ApiResponse.of(Map.of("id", id, "status", r.status()));
    }

    @PostMapping("/users/{id}/plan")
    public ApiResponse<Map<String, Object>> plan(@PathVariable String id, @Valid @RequestBody PlanRequest r) {
        if (Db.count(jdbc, "SELECT count(*) FROM users WHERE id = ?", id) == 0) {
            throw ApiException.notFound("User");
        }
        return ApiResponse.of(billing.setPlan(CurrentUser.requireId(), id, r.plan()));
    }

    @GetMapping("/audit")
    @Transactional(readOnly = true)
    public ApiResponse<List<Map<String, Object>>> audit() {
        return ApiResponse.of(Db.list(jdbc, """
                SELECT a.id, a.event_kind AS kind, a.target_type AS "targetType", a.target_id AS "targetId", a.details,
                       a.created_at AS "createdAt", u.username AS actor
                FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.created_at DESC LIMIT 300"""));
    }
}
