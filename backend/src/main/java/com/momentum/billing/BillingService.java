package com.momentum.billing;

import com.momentum.billing.Entitlements.Feature;
import com.momentum.common.Db;
import com.momentum.common.audit.AuditService;
import com.momentum.common.error.ApiException;
import com.momentum.common.error.ErrorCode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class BillingService {

    private final JdbcTemplate jdbc;
    private final AuditService audit;
    private final Clock clock;

    public BillingService(JdbcTemplate jdbc, AuditService audit, Clock clock) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.clock = clock;
    }

    /** Active plan of the user; FREE when there is no (active) subscription row. */
    @Transactional(readOnly = true)
    public String plan(String userId) {
        return Db.one(jdbc, """
                SELECT plan FROM subscriptions WHERE user_id = ? AND status IN ('ACTIVE','TRIALING') AND (renews_at IS NULL OR renews_at > ?)""",
                userId, clock.instant()).map(r -> (String) r.get("plan")).orElse("FREE");
    }

    public boolean has(String userId, Feature f) {
        return Entitlements.has(plan(userId), f);
    }

    public void require(String userId, Feature f, String message) {
        if (!has(userId, f)) {
            throw new ApiException(ErrorCode.FORBIDDEN, message);
        }
    }

    @Transactional(readOnly = true)
    public Map<String, Object> me(String userId) {
        String plan = plan(userId);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("plan", plan);
        out.put("features", Entitlements.features(plan).stream().map(Enum::name).sorted().toList());
        out.put("subscription", Db.one(jdbc, """
                SELECT plan, status, provider, started_at AS "startedAt", renews_at AS "renewsAt" FROM subscriptions WHERE user_id = ?""", userId)
                .orElse(null));
        out.put("billingLive", false);
        return out;
    }

    /** Admin-only manual plan assignment (no payment provider is integrated). */
    @Transactional
    public Map<String, Object> setPlan(String adminId, String userId, String plan) {
        Instant now = clock.instant();
        Db.update(jdbc, """
                INSERT INTO subscriptions (user_id, plan, status, provider, started_at, updated_at) VALUES (?,?, 'ACTIVE', 'MANUAL', ?, ?)
                ON CONFLICT (user_id) DO UPDATE SET plan = EXCLUDED.plan, status = 'ACTIVE', updated_at = EXCLUDED.updated_at""",
                userId, plan, now, now);
        audit.record(adminId, "PLAN_CHANGED", "USER", userId, plan);
        return me(userId);
    }
}
