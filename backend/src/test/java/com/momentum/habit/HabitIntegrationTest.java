package com.momentum.habit;

import com.fasterxml.jackson.databind.JsonNode;
import com.momentum.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class HabitIntegrationTest extends IntegrationTestBase {

    static Map<String, Object> habit(String kind, String title, String schedule) {
        Map<String, Object> m = new HashMap<>();
        m.put("kind", kind);
        m.put("title", title);
        m.put("cue", "After breakfast");
        m.put("minimumAction", "Read one page");
        m.put("recoveryPlan", "Do one page the next day");
        m.put("difficulty", 2);
        m.put("schedule", schedule);
        m.put("daysMask", 127);
        m.put("reminderEnabled", false);
        m.put("startDate", "2026-11-20");
        if (schedule.equals("WEEKLY_TIMES")) {
            m.put("timesPerWeek", 3);
        }
        return m;
    }

    @Test
    void logPartialMissedAndRecoverWithoutLosingHistory() throws Exception {
        clock.set(Instant.parse("2026-12-03T10:00:00Z"));
        TestUser u = register("hab");
        Map<String, Object> read = habit("BUILD", "Read", "DAILY");
        read.put("startDate", "2026-11-30");
        String id = data(doPost(API + "/habits", u, read)).get("id").asText();
        doPost(API + "/habits/" + id + "/logs", u, Map.of("date", "2026-11-30", "status", "DONE"));
        JsonNode missed = data(doPost(API + "/habits/" + id + "/logs", u, Map.of("date", "2026-12-01", "status", "MISSED", "note", "late meeting")));
        assertThat(missed.get("message").asText()).contains("Do one page the next day");
        doPost(API + "/habits/" + id + "/logs", u, Map.of("date", "2026-12-02", "status", "PARTIAL"));
        JsonNode h = data(doGet(API + "/habits/" + id, u));
        assertThat(h.get("stats30").get("totalDone").asInt()).isEqualTo(1);
        assertThat(h.get("stats30").get("recoveries").asInt()).isEqualTo(1);
        // upsert: correcting a day replaces the log
        doPost(API + "/habits/" + id + "/logs", u, Map.of("date", "2026-12-01", "status", "DONE"));
        assertThat(data(doGet(API + "/habits/" + id, u)).get("stats30").get("totalDone").asInt()).isEqualTo(2);
    }

    @Test
    void futureDaysSlipRulesAndRescheduling() throws Exception {
        clock.set(Instant.parse("2026-12-03T10:00:00Z"));
        TestUser u = register("hab2");
        String build = data(doPost(API + "/habits", u, habit("BUILD", "Code", "DAILY"))).get("id").asText();
        assertThat(status(doPost(API + "/habits/" + build + "/logs", u, Map.of("date", "2026-12-05", "status", "DONE")))).isEqualTo(400);
        assertThat(status(doPost(API + "/habits/" + build + "/logs", u, Map.of("date", "2026-12-03", "status", "SLIP")))).isEqualTo(400);
        assertThat(status(doPost(API + "/habits/" + build + "/logs", u, Map.of("date", "2026-12-02", "status", "RESCHEDULED")))).isEqualTo(400);
        assertThat(status(doPost(API + "/habits/" + build + "/logs", u,
                Map.of("date", "2026-12-02", "status", "RESCHEDULED", "rescheduledTo", "2026-12-04")))).isEqualTo(200);
        String reduce = data(doPost(API + "/habits", u, habit("REDUCE", "Late YouTube", "DAILY"))).get("id").asText();
        assertThat(status(doPost(API + "/habits/" + reduce + "/logs", u, Map.of("date", "2026-12-03", "status", "SLIP", "minutes", 50)))).isEqualTo(200);
    }

    @Test
    void weeklyTimesHabitAndStackingOrder() throws Exception {
        clock.set(Instant.parse("2026-12-03T10:00:00Z"));
        TestUser u = register("hab3");
        String anchor = data(doPost(API + "/habits", u, habit("BUILD", "Breakfast", "DAILY"))).get("id").asText();
        Map<String, Object> stacked = habit("BUILD", "Read after breakfast", "WEEKLY_TIMES");
        stacked.put("stackAfterHabitId", anchor);
        String s = data(doPost(API + "/habits", u, stacked)).get("id").asText();
        Map<String, Object> self = habit("BUILD", "x", "DAILY");
        self.put("stackAfterHabitId", s);
        assertThat(status(doPut(API + "/habits/" + s, u, self))).isEqualTo(400);
        JsonNode list = data(doGet(API + "/habits", u)).get("habits");
        assertThat(list.get(0).get("id").asText()).isEqualTo(anchor);
        assertThat(list.get(1).get("id").asText()).isEqualTo(s);
        assertThat(list.get(1).get("dueToday").asBoolean()).isTrue();
    }

    @Test
    void timezoneDecidesWhichDayIsToday() throws Exception {
        clock.set(Instant.parse("2026-12-03T22:00:00Z")); // already Dec 4 in Dhaka
        TestUser u = register("habtz", "Asia/Dhaka");
        String id = data(doPost(API + "/habits", u, habit("BUILD", "Walk", "DAILY"))).get("id").asText();
        assertThat(status(doPost(API + "/habits/" + id + "/logs", u, Map.of("date", "2026-12-04", "status", "DONE")))).isEqualTo(200);
        assertThat(data(doGet(API + "/habits", u)).get("date").asText()).isEqualTo("2026-12-04");
    }

    @Test
    void behaviorPlanEventsMirrorSlipsAndFlagSevereDistress() throws Exception {
        clock.set(Instant.parse("2026-12-03T21:00:00Z"));
        TestUser u = register("beh");
        String habitId = data(doPost(API + "/habits", u, habit("REDUCE", "Night scrolling", "DAILY"))).get("id").asText();
        Map<String, Object> plan = new HashMap<>(Map.of("behavior", "Scrolling in bed", "habitId", habitId, "severity", 2, "step", 1));
        JsonNode p = data(doPost(API + "/behavior/plans", u, plan));
        assertThat(p.get("supportSuggested").asBoolean()).isFalse();
        String planId = p.get("id").asText();
        String repl = data(doPost(API + "/behavior/plans/" + planId + "/replacements", u, Map.of("description", "Audiobook")))
                .get("replacements").get(0).get("id").asText();
        JsonNode urge = data(doPost(API + "/behavior/plans/" + planId + "/events", u,
                Map.of("resisted", true, "minutes", 0, "replacementId", repl, "helped", true)));
        assertThat(urge.get("message").asText()).contains("let it pass");
        doPost(API + "/behavior/plans/" + planId + "/events", u, Map.of("resisted", false, "minutes", 40, "note", "honestly I can't stop"));
        JsonNode after = data(doGet(API + "/behavior/plans/" + planId, u));
        assertThat(after.get("supportSuggested").asBoolean()).isTrue();
        assertThat(after.get("supportMessage").asText()).contains("counsellor");
        assertThat(after.get("insights").get("resistRate").asInt()).isEqualTo(50);
        assertThat(data(doGet(API + "/habits/" + habitId, u)).get("logs").get(0).get("status").asText()).isEqualTo("SLIP");
    }
}
