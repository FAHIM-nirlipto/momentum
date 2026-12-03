package com.momentum.time;

import com.fasterxml.jackson.databind.JsonNode;
import com.momentum.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class TimeIntegrationTest extends IntegrationTestBase {

    static final String DEEP = "00000000-0000-0000-0000-00000000c001";
    static final String ENT = "00000000-0000-0000-0000-00000000c009";
    static final String FAMILY = "00000000-0000-0000-0000-00000000c006";

    static Map<String, Object> entry(String cat, String from, String to) {
        Map<String, Object> m = new HashMap<>();
        m.put("categoryId", cat);
        m.put("startedAt", from);
        m.put("endedAt", to);
        return m;
    }

    @Test
    void timerStartStopAndIdleTrim() throws Exception {
        clock.set(Instant.parse("2026-12-03T09:00:00Z"));
        TestUser u = register("timer");
        doPost(API + "/time/timer/start", u, Map.of("categoryId", DEEP, "description", "Coding"));
        assertThat(data(doGet(API + "/time/timer", u)).get("categoryId").asText()).isEqualTo(DEEP);
        clock.advance(Duration.ofHours(3));
        // user was idle for the last 2 hours: stop at 10:00
        JsonNode stopped = data(doPost(API + "/time/timer/stop", u, Map.of("endAt", "2026-12-03T10:00:00Z")));
        assertThat(stopped.get("endedAt").asText()).isEqualTo("2026-12-03T10:00:00Z");
        assertThat(data(doGet(API + "/time/timer", u)).isNull()).isTrue();
    }

    @Test
    void overlapsAreRejectedAndCorrectionsWork() throws Exception {
        clock.set(Instant.parse("2026-12-03T20:00:00Z"));
        TestUser u = register("overlap");
        String id = data(doPost(API + "/time/entries", u, entry(DEEP, "2026-12-03T09:00:00Z", "2026-12-03T10:00:00Z"))).get("id").asText();
        assertThat(status(doPost(API + "/time/entries", u, entry(ENT, "2026-12-03T09:30:00Z", "2026-12-03T10:30:00Z")))).isEqualTo(400);
        assertThat(status(doPost(API + "/time/entries", u, entry(ENT, "2026-12-03T10:00:00Z", "2026-12-03T10:30:00Z")))).isEqualTo(201);
        assertThat(status(doPost(API + "/time/entries", u, entry(ENT, "2026-12-03T21:00:00Z", "2026-12-03T22:00:00Z")))).isEqualTo(400); // future
        // correct the first entry (it was really family time, and shorter)
        Map<String, Object> fix = entry(FAMILY, "2026-12-03T09:00:00Z", "2026-12-03T09:45:00Z");
        fix.put("valueRating", "MEANINGFUL");
        assertThat(data(doPut(API + "/time/entries/" + id, u, fix)).get("categoryLabel").asText()).isEqualTo("Family");
    }

    @Test
    void dayReportClipsAtMidnightAndTotalsByCategory() throws Exception {
        clock.set(Instant.parse("2026-12-04T12:00:00Z"));
        TestUser u = register("report");
        doPost(API + "/time/entries", u, entry(ENT, "2026-12-03T23:00:00Z", "2026-12-04T01:00:00Z"));
        doPost(API + "/time/entries", u, entry(DEEP, "2026-12-03T09:00:00Z", "2026-12-03T11:30:00Z"));
        JsonNode day = data(doGet(API + "/time/report/day/2026-12-03", u));
        assertThat(day.get("trackedMinutes").asInt()).isEqualTo(210);
        assertThat(day.get("entertainmentMinutes").asInt()).isEqualTo(60);
        assertThat(day.get("byKind").get("FOCUS").asInt()).isEqualTo(150);
        assertThat(day.get("untrackedMinutes").asInt()).isEqualTo(1440 - 210);
        JsonNode next = data(doGet(API + "/time/report/day/2026-12-04", u));
        assertThat(next.get("entertainmentMinutes").asInt()).isEqualTo(60);
        assertThat(next.get("dayMinutes").asInt()).isEqualTo(720); // today: only up to now

        assertThat(status(doPut(API + "/time/audits/DAY/2026-12-03", u, Map.of("changeNext", "Stop series at 23:00")))).isEqualTo(200);
        assertThat(data(doGet(API + "/time/report/day/2026-12-03", u)).get("audit").get("changeNext").asText()).contains("23:00");
    }

    @Test
    void customCategories() throws Exception {
        TestUser u = register("cat");
        JsonNode cats = data(doPost(API + "/time/categories", u, Map.of("label", "Side project", "kind", "WORK", "color", "#123456")));
        assertThat(cats.toString()).contains("Side project");
        assertThat(status(doPost(API + "/time/categories", u, Map.of("label", "Side project", "kind", "WORK", "color", "#123456")))).isEqualTo(400);
    }
}
