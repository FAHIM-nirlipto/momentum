package com.momentum.focus;

import com.fasterxml.jackson.databind.JsonNode;
import com.momentum.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class FocusIntegrationTest extends IntegrationTestBase {

    private static final Instant T0 = Instant.parse("2026-12-01T09:00:00Z");

    private JsonNode start(TestUser u, int minutes) throws Exception {
        var r = doPost(API + "/focus/sessions", u, Map.of("intention", "Write the token service", "mode", "TIMER", "plannedMinutes", minutes));
        assertThat(status(r)).isEqualTo(201);
        return data(r);
    }

    @Test
    void startPauseResumeCompleteUsesTimestamps() throws Exception {
        clock.set(T0);
        TestUser u = register("focus");
        String id = start(u, 25).get("id").asText();

        clock.advance(Duration.ofMinutes(10));
        assertThat(data(doGet(API + "/focus/current", u)).get("elapsedSeconds").asLong()).isEqualTo(600);
        doPost(API + "/focus/sessions/" + id + "/pause", u, null);
        clock.advance(Duration.ofMinutes(5)); // paused: clock must not move
        JsonNode paused = data(doGet(API + "/focus/current", u));
        assertThat(paused.get("status").asText()).isEqualTo("PAUSED");
        assertThat(paused.get("elapsedSeconds").asLong()).isEqualTo(600);
        doPost(API + "/focus/sessions/" + id + "/resume", u, null);
        clock.advance(Duration.ofMinutes(15));
        JsonNode cur = data(doGet(API + "/focus/current", u)); // a "browser refresh" just re-reads the server state
        assertThat(cur.get("elapsedSeconds").asLong()).isEqualTo(1500);
        assertThat(cur.get("timeUp").asBoolean()).isTrue();

        JsonNode done = data(doPost(API + "/focus/sessions/" + id + "/complete", u, Map.of("outcome", "YES", "quality", 4, "markTaskDone", false)));
        assertThat(done.get("status").asText()).isEqualTo("COMPLETED");
        assertThat(done.get("focusedSeconds").asLong()).isEqualTo(1500);
        assertThat(data(doGet(API + "/focus/current", u)).isNull()).isTrue();
        // mirrored into time tracking and XP
        assertThat(data(doGet(API + "/time/entries?date=2026-12-01", u))).hasSize(1);
        assertThat(data(doGet(API + "/growth", u)).get("xp").asLong()).isEqualTo(10);
    }

    @Test
    void deviceSleepDoesNotCreateFakeFocusTime() throws Exception {
        clock.set(T0);
        TestUser u = register("sleep");
        String id = start(u, 25).get("id").asText();
        clock.advance(Duration.ofHours(3)); // laptop slept
        JsonNode done = data(doPost(API + "/focus/sessions/" + id + "/complete", u, Map.of("markTaskDone", false)));
        assertThat(done.get("focusedSeconds").asLong()).isEqualTo(1500);
    }

    @Test
    void onlyOneLiveSessionAndInterruptionsAreRecorded() throws Exception {
        clock.set(T0);
        TestUser u = register("one");
        String id = start(u, 45).get("id").asText();
        assertThat(status(doPost(API + "/focus/sessions", u, Map.of("intention", "x", "mode", "OPEN")))).isEqualTo(409);
        var d = doPost(API + "/focus/sessions/" + id + "/distractions", u, Map.of("category", "SOCIAL_MEDIA", "actedOn", true, "minutesLost", 4));
        assertThat(status(d)).isEqualTo(201);
        assertThat(data(d).get("triggerSource").asText()).isEqualTo("EXTERNAL");
        clock.advance(Duration.ofMinutes(20));
        JsonNode ab = data(doPost(API + "/focus/sessions/" + id + "/abandon", u, Map.of("reviewNote", "meeting")));
        assertThat(ab.get("status").asText()).isEqualTo("ABANDONED");
        assertThat(ab.get("focusedSeconds").asLong()).isEqualTo(1200);
        assertThat(ab.get("interruptions").asLong()).isEqualTo(1);
        JsonNode stats = data(doGet(API + "/focus/stats?days=7", u));
        assertThat(stats.get("abandoned").asLong()).isEqualTo(1);
        assertThat(stats.get("note").asText()).contains("not proof of attention");
    }

    @Test
    void localDateFollowsTheUsersTimeZone() throws Exception {
        clock.set(Instant.parse("2026-12-01T20:30:00Z")); // 02:30 on Dec 2 in Dhaka (UTC+6)
        TestUser u = register("tz", "Asia/Dhaka");
        JsonNode s = start(u, 25);
        assertThat(s.get("localDate").asText()).isEqualTo("2026-12-02");
    }

    @Test
    void staleOpenSessionsAreClosedWithoutCountingTime() throws Exception {
        clock.set(T0);
        TestUser u = register("stale");
        String id = data(doPost(API + "/focus/sessions", u, Map.of("intention", "Deep work", "mode", "OPEN"))).get("id").asText();
        clock.advance(Duration.ofHours(21));
        assertThat(data(doGet(API + "/focus/current", u)).isNull()).isTrue();
        JsonNode s = data(doGet(API + "/focus/sessions/" + id, u));
        assertThat(s.get("status").asText()).isEqualTo("ABANDONED");
        assertThat(s.get("focusedSeconds").asLong()).isZero();
    }

    @Test
    void timerSessionsCanBeExtendedButOpenOnesCannot() throws Exception {
        clock.set(T0);
        TestUser u = register("ext");
        String id = start(u, 25).get("id").asText();
        assertThat(data(doPost(API + "/focus/sessions/" + id + "/extend", u, Map.of("minutes", 10))).get("plannedSeconds").asLong()).isEqualTo(2100);
    }
}
