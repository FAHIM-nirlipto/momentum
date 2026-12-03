package com.momentum.goal;

import com.fasterxml.jackson.databind.JsonNode;
import com.momentum.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class GoalPlanningIntegrationTest extends IntegrationTestBase {

    static Map<String, Object> goal(String level, String title, String parentId) {
        Map<String, Object> m = new HashMap<>();
        m.put("level", level);
        m.put("title", title);
        m.put("category", "CAREER");
        m.put("priority", 1);
        m.put("difficulty", 3);
        if (parentId != null) {
            m.put("parentId", parentId);
        }
        return m;
    }

    @Test
    void hierarchyMilestonesAndProgress() throws Exception {
        clock.set(Instant.parse("2026-12-03T08:00:00Z"));
        TestUser u = register("goal");
        String vision = data(doPost(API + "/goals", u, goal("VISION", "Skilled engineer", null))).get("id").asText();
        String lt = data(doPost(API + "/goals", u, goal("LONG_TERM", "Java backend developer", vision))).get("id").asText();
        String q = data(doPost(API + "/goals", u, goal("QUARTERLY", "Master Spring Boot", lt))).get("id").asText();
        // a weekly goal cannot be the parent of a yearly goal
        assertThat(status(doPost(API + "/goals", u, goal("YEARLY", "x", q)))).isEqualTo(400);
        // a goal cannot be moved under its own descendant
        assertThat(status(doPut(API + "/goals/" + lt, u, goal("LONG_TERM", "Java backend developer", q)))).isEqualTo(400);

        doPost(API + "/goals/" + q + "/milestones", u, Map.of("title", "Security"));
        JsonNode g = data(doPost(API + "/goals/" + q + "/milestones", u, Map.of("title", "JPA")));
        String m1 = g.get("milestones").get(0).get("id").asText();
        JsonNode after = data(doPost(API + "/goals/milestones/" + m1 + "/done", u, Map.of("done", true)));
        assertThat(after.get("progress").asInt()).isEqualTo(50);
        // parent progress follows the children
        assertThat(data(doGet(API + "/goals/" + lt, u)).get("progress").asInt()).isEqualTo(50);
        JsonNode tree = data(doGet(API + "/goals/tree", u));
        assertThat(tree.get(0).get("title").asText()).isEqualTo("Skilled engineer");
        assertThat(tree.get(0).get("children").get(0).get("children").get(0).get("title").asText()).isEqualTo("Master Spring Boot");
        data(doPost(API + "/goals/" + q + "/status", u, Map.of("status", "COMPLETED")));
        assertThat(data(doGet(API + "/goals/" + q, u)).get("progress").asInt()).isEqualTo(100);
    }

    @Test
    void dependenciesBlockAndCyclesAreRejected() throws Exception {
        TestUser u = register("dep");
        String a = data(doPost(API + "/goals", u, goal("MONTHLY", "Learn SQL", null))).get("id").asText();
        String b = data(doPost(API + "/goals", u, goal("MONTHLY", "Build API", null))).get("id").asText();
        JsonNode withDep = data(doPost(API + "/goals/" + b + "/dependencies", u, Map.of("dependsOnId", a)));
        assertThat(withDep.get("blocked").asBoolean()).isTrue();
        assertThat(status(doPost(API + "/goals/" + a + "/dependencies", u, Map.of("dependsOnId", b)))).isEqualTo(400);
        doPost(API + "/goals/" + a + "/status", u, Map.of("status", "COMPLETED"));
        assertThat(data(doGet(API + "/goals/" + b, u)).get("blocked").asBoolean()).isFalse();
    }

    @Test
    void deadlinePaceAndFocusHint() throws Exception {
        clock.set(Instant.parse("2026-12-03T08:00:00Z"));
        TestUser u = register("pace");
        Map<String, Object> g = goal("MONTHLY", "Finish course", null);
        g.put("startDate", "2026-11-23");
        g.put("targetDate", "2026-12-13");
        g.put("manualProgress", 10);
        JsonNode created = data(doPost(API + "/goals", u, g));
        assertThat(created.get("pace").asText()).isEqualTo("BEHIND");
        assertThat(created.get("daysLeft").asInt()).isEqualTo(10);
        for (int i = 0; i < 4; i++) {
            doPost(API + "/goals", u, goal("YEARLY", "Goal " + i, null));
        }
        assertThat(data(doGet(API + "/goals", u)).get("focusHint").asText()).contains("fewer");
    }

    @Test
    void tasksDailyPlanDraftAndHourlyBlocks() throws Exception {
        clock.set(Instant.parse("2026-12-03T08:00:00Z"));
        TestUser u = register("plan");
        String t1 = data(doPost(API + "/tasks", u, Map.of("title", "Implement JWT", "priority", 1))).get("id").asText();
        String t2 = data(doPost(API + "/tasks", u, Map.of("title", "Tests", "priority", 2, "dueDate", "2026-12-04"))).get("id").asText();
        JsonNode day = data(doPut(API + "/plans/day/2026-12-03?commit=true", u,
                Map.of("mainOutcome", "Login works", "priority1TaskId", t1, "plannedFocusMinutes", 420)));
        assertThat(day.get("plan").get("committedAt").isNull()).isFalse();
        assertThat(day.get("warnings").toString()).contains("sustainable");
        assertThat(status(doPut(API + "/plans/day/2026-12-03", u, Map.of("priority1TaskId", t1, "priority2TaskId", t1, "plannedFocusMinutes", 60)))).isEqualTo(400);

        doPost(API + "/plans/day/2026-12-03/blocks", u, Map.of("startMinute", 540, "endMinute", 600, "kind", "FOCUS", "label", "JWT", "taskId", t1));
        assertThat(status(doPost(API + "/plans/day/2026-12-03/blocks", u, Map.of("startMinute", 570, "endMinute", 630, "kind", "TASK", "label", "x")))).isEqualTo(400);
        String block = data(doGet(API + "/plans/day/2026-12-03", u)).get("blocks").get(0).get("id").asText();
        JsonNode moved = data(doPost(API + "/plans/blocks/" + block + "/status", u, Map.of("status", "RESCHEDULED", "rescheduleToMinute", 660)));
        assertThat(moved.get("blocks")).hasSize(2);
        assertThat(moved.get("blocks").get(1).get("startMinute").asInt()).isEqualTo(660);

        // evening: draft tomorrow from what is really open (t1 unfinished priority carries over first)
        JsonNode draft = data(doPost(API + "/plans/day/2026-12-04/draft", u, null));
        assertThat(draft.get("plan").get("source").asText()).isEqualTo("DRAFT");
        assertThat(draft.get("plan").get("priority1TaskId").asText()).isEqualTo(t1);
        assertThat(draft.get("plan").get("priority2TaskId").asText()).isEqualTo(t2);
        assertThat(draft.get("plan").get("committedAt").isNull()).isTrue();

        doPost(API + "/tasks/" + t1 + "/status", u, Map.of("status", "DONE"));
        assertThat(data(doGet(API + "/tasks?view=DONE", u))).hasSize(1);
    }
}
