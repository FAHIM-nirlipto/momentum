package com.momentum.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.momentum.support.IntegrationTestBase;
import com.momentum.user.domain.Role;
import com.momentum.user.service.PersonalData;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

class SecurityPrivacyIntegrationTest extends IntegrationTestBase {

    /** Tables with a user_id that are deliberately not personal records (audit trail; AI messages go with conversations). */
    private static final List<String> NOT_PERSONAL = List.of("audit_logs", "notification_delivery_logs");

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void everyTableWithAUserIdIsCoveredByExportAndErase() {
        List<String> tables = jdbc.queryForList("""
                SELECT DISTINCT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'user_id'""",
                String.class);
        List<String> covered = new ArrayList<>(PersonalData.TABLES);
        covered.addAll(PersonalData.ACCOUNT_TABLES);
        covered.addAll(NOT_PERSONAL);
        assertThat(covered).containsAll(tables);
    }

    @Test
    void apiResponsesCarryLockedDownSecurityHeaders() throws Exception {
        var plain = mvc.perform(get(API + "/system/status")).andReturn().getResponse();
        assertThat(plain.getHeader("Content-Security-Policy")).isEqualTo("default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
        assertThat(plain.getHeader("X-Frame-Options")).isEqualTo("DENY");
        assertThat(plain.getHeader("Strict-Transport-Security")).isNull();
        var secure = mvc.perform(get(API + "/system/status").secure(true)).andReturn().getResponse();
        assertThat(secure.getHeader("Strict-Transport-Security")).isEqualTo("max-age=31536000 ; includeSubDomains");
        var unauthorized = mvc.perform(get(API + "/goals")).andReturn().getResponse();
        assertThat(unauthorized.getHeader("Content-Security-Policy")).isNotNull();
    }

    @Test
    void invalidAndMissingTokensAreRejected() throws Exception {
        assertThat(status(doGet(API + "/dashboard", null))).isEqualTo(401);
        assertThat(status(mvc.perform(get(API + "/goals").header("Authorization", "Bearer not.a.jwt")).andReturn())).isEqualTo(401);
        assertThat(status(mvc.perform(get(API + "/journal").header("Authorization", "Bearer eyJhbGciOiJIUzI1NiJ9.e30.x")).andReturn())).isEqualTo(401);
    }

    @Test
    void usersCannotReadOrChangeEachOthersRecords() throws Exception {
        TestUser a = register("pa");
        TestUser b = register("pb");
        String goal = data(doPost(API + "/goals", a, Map.of("level", "YEARLY", "title", "Private goal", "category", "PERSONAL", "priority", 1, "difficulty", 2)))
                .get("id").asText();
        String task = data(doPost(API + "/tasks", a, Map.of("title", "Secret task", "priority", 1))).get("id").asText();
        String journal = data(doPost(API + "/journal", a, Map.of("body", "my private thoughts"))).get("id").asText();
        String focus = data(doPost(API + "/focus/sessions", a, Map.of("intention", "x", "mode", "OPEN"))).get("id").asText();

        assertThat(data(doGet(API + "/goals", b)).get("goals")).isEmpty();
        assertThat(status(doGet(API + "/goals/" + goal, b))).isEqualTo(404);
        assertThat(status(doPost(API + "/goals/" + goal + "/status", b, Map.of("status", "DROPPED")))).isEqualTo(404);
        assertThat(status(doPost(API + "/tasks/" + task + "/status", b, Map.of("status", "DONE")))).isEqualTo(404);
        assertThat(status(doDelete(API + "/journal/" + journal, b))).isEqualTo(404);
        assertThat(data(doGet(API + "/journal", b))).isEmpty();
        assertThat(status(doPost(API + "/focus/sessions/" + focus + "/complete", b, Map.of("markTaskDone", false)))).isEqualTo(404);
        assertThat(status(doPost(API + "/focus/sessions/" + focus + "/distractions", b, Map.of("category", "OTHER", "actedOn", false, "minutesLost", 0)))).isEqualTo(404);
        // b can't attach a's goal to their own task
        assertThat(status(doPost(API + "/tasks", b, Map.of("title", "steal", "priority", 1, "goalId", goal)))).isEqualTo(404);
        assertThat(data(doGet(API + "/goals/" + goal, a)).get("status").asText()).isEqualTo("ACTIVE");
    }

    @Test
    void adminRoutesNeedTheAdminRoleAndNeverExposePrivateContent() throws Exception {
        TestUser u = register("plain");
        assertThat(status(doGet(API + "/admin/dashboard", u))).isEqualTo(403);
        TestUser admin = registerWithRole(Role.ADMIN);
        JsonNode d = data(doGet(API + "/admin/dashboard", admin));
        assertThat(d.get("note").asText()).contains("Aggregate");
        assertThat(status(doPost(API + "/admin/users/" + u.id() + "/plan", admin, Map.of("plan", "PREMIUM")))).isEqualTo(200);
        assertThat(data(doGet(API + "/billing/me", u)).get("plan").asText()).isEqualTo("PREMIUM");
        assertThat(status(doPost(API + "/admin/users/" + u.id() + "/status", admin, Map.of("status", "SUSPENDED")))).isEqualTo(200);
        assertThat(status(doGet(API + "/dashboard", u))).isEqualTo(401); // suspended token stops working
    }

    @Test
    void extensionTokenOnlyOpensTheExtensionEndpoints() throws Exception {
        TestUser u = register("ext");
        String token = data(doPost(API + "/extension/tokens", u, Map.of("label", "Chrome"))).get("token").asText();
        assertThat(status(mvc.perform(get(API + "/extension/config").header(ExtensionTokenFilter.HEADER, token)).andReturn())).isEqualTo(200);
        assertThat(status(mvc.perform(get(API + "/goals").header(ExtensionTokenFilter.HEADER, token)).andReturn())).isEqualTo(401);
        assertThat(status(mvc.perform(get(API + "/journal").header(ExtensionTokenFilter.HEADER, token)).andReturn())).isEqualTo(401);
        assertThat(status(mvc.perform(get(API + "/extension/config").header(ExtensionTokenFilter.HEADER, "mx_wrong")).andReturn())).isEqualTo(401);
        // usage tracking is opt-in
        doPost(API + "/distractions/items", u, Map.of("kind", "WEBSITE", "pattern", "https://www.YouTube.com/watch?v=1", "rule", "FOCUS_BLOCK",
                "allowInBreaks", true, "enabled", true));
        var usage = mvc.perform(post(API + "/extension/usage").header(ExtensionTokenFilter.HEADER, token).contentType("application/json")
                .content("{\"pattern\":\"youtube.com\",\"seconds\":120,\"blockedAttempts\":1}")).andReturn();
        assertThat(status(usage)).isEqualTo(403);
        String tokenId = data(doGet(API + "/extension/tokens", u)).get(0).get("id").asText();
        doDelete(API + "/extension/tokens/" + tokenId, u);
        assertThat(status(mvc.perform(get(API + "/extension/config").header(ExtensionTokenFilter.HEADER, token)).andReturn())).isEqualTo(401);
    }

    @Test
    void exportEraseAndDeleteAccount() throws Exception {
        TestUser u = register("er");
        doPost(API + "/goals", u, Map.of("level", "YEARLY", "title", "Read 20 books", "category", "LEARNING", "priority", 1, "difficulty", 2));
        doPut(API + "/journal/daily/2026-12-01", u, Map.of("grateful", "health", "improve", "sleep earlier"));
        var export = doGet(API + "/users/me/export", u);
        assertThat(export.getResponse().getContentAsString()).contains("Read 20 books").contains("sleep earlier").doesNotContain("password_hash");
        assertThat(status(doPost(API + "/users/me/erase-records", u, Map.of("password", "wrong")))).isEqualTo(400);
        assertThat(status(doPost(API + "/users/me/erase-records", u, Map.of("password", PASSWORD)))).isEqualTo(204);
        assertThat(data(doGet(API + "/goals", u)).get("goals")).isEmpty();
        assertThat(data(doGet(API + "/journal", u))).isEmpty();
        assertThat(status(doGet(API + "/auth/me", u))).isEqualTo(200);
        assertThat(status(doPost(API + "/users/me/delete-account", u, Map.of("password", PASSWORD)))).isEqualTo(204);
        assertThat(users.findById(u.id())).isEmpty();
        assertThat(status(doGet(API + "/auth/me", u))).isEqualTo(401);
    }

    @Test
    void rateLimiterRefillsOverTime() {
        com.momentum.support.MutableClock c = new com.momentum.support.MutableClock();
        c.set(java.time.Instant.parse("2026-12-03T10:00:00Z"));
        RateLimiter limiter = new RateLimiter(c);
        for (int i = 0; i < 3; i++) {
            assertThat(limiter.tryAcquire("login|1.2.3.4", 3)).isTrue();
        }
        assertThat(limiter.tryAcquire("login|1.2.3.4", 3)).isFalse();
        assertThat(limiter.tryAcquire("login|5.6.7.8", 3)).isTrue();
        c.advance(java.time.Duration.ofSeconds(21));
        assertThat(limiter.tryAcquire("login|1.2.3.4", 3)).isTrue();
    }
}
