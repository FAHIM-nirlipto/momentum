package com.momentum.identity;

import com.momentum.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

class AuthIntegrationTest extends IntegrationTestBase {

    @Test
    void registerStoresTimezoneAndReturnsSettings() throws Exception {
        TestUser u = register("auth", "Asia/Dhaka");
        MvcResult me = doGet(API + "/auth/me", u);
        assertThat(status(me)).isEqualTo(200);
        assertThat(data(me).get("settings").get("timezone").asText()).isEqualTo("Asia/Dhaka");
        assertThat(data(me).get("roles").toString()).contains("USER");
    }

    @Test
    void unknownTimezoneFallsBackToUtc() throws Exception {
        TestUser u = register("tzbad", "Mars/Olympus");
        assertThat(data(doGet(API + "/auth/me", u)).get("settings").get("timezone").asText()).isEqualTo("UTC");
    }

    @Test
    void duplicateUsernameIsRejected() throws Exception {
        TestUser u = register("dup");
        MvcResult r = doPost(API + "/auth/register", null, Map.of("email", "x" + u.username() + "@example.com",
                "username", u.username(), "displayName", "X", "password", PASSWORD));
        assertThat(status(r)).isEqualTo(400);
        assertThat(body(r).get("error").get("fields").get("username").asText()).contains("taken");
    }

    @Test
    void wrongPasswordIs401AndProtectedRoutesNeedAToken() throws Exception {
        TestUser u = register("pw");
        assertThat(status(doPost(API + "/auth/login", null, Map.of("login", u.username(), "password", "nope12345")))).isEqualTo(401);
        assertThat(status(doGet(API + "/goals", null))).isEqualTo(401);
    }

    @Test
    void refreshRotatesAndReuseRevokesTheFamily() throws Exception {
        clock.set(java.time.Instant.parse("2026-12-03T10:00:00Z"));
        TestUser u = register("rot");
        MvcResult first = mvc.perform(post(API + "/auth/refresh").cookie(u.refresh())).andReturn();
        assertThat(status(first)).isEqualTo(200);
        var rotated = first.getResponse().getCookie("mo_refresh");
        assertThat(rotated.getValue()).isNotEqualTo(u.refresh().getValue());
        // replaying the old token after the grace window = theft signal -> 401 and the new token dies too
        clock.advance(java.time.Duration.ofMinutes(5));
        assertThat(status(mvc.perform(post(API + "/auth/refresh").cookie(u.refresh())).andReturn())).isEqualTo(401);
        assertThat(status(mvc.perform(post(API + "/auth/refresh").cookie(rotated)).andReturn())).isEqualTo(401);
    }

    @Test
    void anAbortedRefreshWithinTheGraceWindowDoesNotLogTheUserOut() throws Exception {
        clock.set(java.time.Instant.parse("2026-12-03T10:00:00Z"));
        TestUser u = register("race");
        // the browser sent this refresh but navigated away before storing the new cookie
        MvcResult lost = mvc.perform(post(API + "/auth/refresh").cookie(u.refresh())).andReturn();
        assertThat(status(lost)).isEqualTo(200);
        clock.advance(java.time.Duration.ofSeconds(3));
        MvcResult retry = mvc.perform(post(API + "/auth/refresh").cookie(u.refresh())).andReturn();
        assertThat(status(retry)).isEqualTo(200);
        assertThat(status(mvc.perform(post(API + "/auth/refresh").cookie(retry.getResponse().getCookie("mo_refresh"))).andReturn())).isEqualTo(200);
        // once the new token was used, the window is closed: replaying the original token is treated as theft
        assertThat(status(mvc.perform(post(API + "/auth/refresh").cookie(u.refresh())).andReturn())).isEqualTo(401);
    }

    @Test
    void changePasswordRequiresTheCurrentOne() throws Exception {
        TestUser u = register("chg");
        assertThat(status(doPost(API + "/auth/change-password", u, Map.of("currentPassword", "wrong123", "newPassword", "NewPass123"))))
                .isEqualTo(400);
        assertThat(status(doPost(API + "/auth/change-password", u, Map.of("currentPassword", PASSWORD, "newPassword", "NewPass123"))))
                .isEqualTo(204);
        assertThat(login(u.username(), "NewPass123").token()).isNotBlank();
    }
}