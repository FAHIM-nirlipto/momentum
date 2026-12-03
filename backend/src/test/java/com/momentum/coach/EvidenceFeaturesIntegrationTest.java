package com.momentum.coach;

import com.fasterxml.jackson.databind.JsonNode;
import com.momentum.habit.HabitService;
import com.momentum.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Features derived from BEHAVIORAL_SCIENCE_NOTES.md (implementation intentions, troubleshooting, park-it notes ...). */
class EvidenceFeaturesIntegrationTest extends IntegrationTestBase {

    @Test
    void habitStrengthModelLevelsOffAroundTheMedianPlateau() {
        assertThat(HabitService.strength(0)).isZero();
        assertThat(HabitService.strength(22)).isEqualTo(63);
        assertThat(HabitService.strength(66)).isEqualTo(95);
        assertThat(HabitService.strength(200)).isEqualTo(100);
    }

    @Test
    void troubleshooterFixesPromptOrAbilityBeforeBlamingMotivation() {
        assertThat(HabitService.troubleshoot("NO_PROMPT", null, null)).contains("Anchor");
        assertThat(HabitService.troubleshoot("TOO_HARD", "Read one page", null)).contains("Read one page");
        assertThat(HabitService.troubleshoot("LOW_MOTIVATION", null, "to sleep better")).contains("to sleep better");
    }

    @Test
    void whereWhenPairAndMissReasonsFlowIntoTheHabitReview() throws Exception {
        clock.set(Instant.parse("2026-12-03T10:00:00Z"));
        TestUser u = register("ev1");
        Map<String, Object> h = new HashMap<>(Map.of("kind", "BUILD", "title", "Read", "cue", "After breakfast", "location", "Kitchen table",
                "pairWith", "Favourite tea", "obstacle", "Phone at the table", "difficulty", 2, "schedule", "DAILY", "daysMask", 127,
                "reminderEnabled", false));
        h.put("startDate", "2026-11-25");
        String id = data(doPost(API + "/habits", u, h)).get("id").asText();
        doPost(API + "/habits/" + id + "/logs", u, Map.of("date", "2026-12-01", "status", "MISSED", "missReason", "NO_PROMPT"));
        doPost(API + "/habits/" + id + "/logs", u, Map.of("date", "2026-12-02", "status", "MISSED", "missReason", "NO_PROMPT"));
        // a reason on a DONE day is ignored
        doPost(API + "/habits/" + id + "/logs", u, Map.of("date", "2026-11-30", "status", "DONE", "missReason", "TOO_HARD"));
        JsonNode d = data(doGet(API + "/habits/" + id, u));
        assertThat(d.get("location").asText()).isEqualTo("Kitchen table");
        assertThat(d.get("pairWith").asText()).isEqualTo("Favourite tea");
        assertThat(d.get("missReasons").get(0).get("reason").asText()).isEqualTo("NO_PROMPT");
        assertThat(d.get("missReasons")).hasSize(1);
        assertThat(d.get("troubleshoot").asText()).contains("Anchor");
        assertThat(d.get("repetitions").asInt()).isEqualTo(1);
        JsonNode checked = data(doPost(API + "/habits/" + id + "/automaticity", u, Map.of("answers", List.of(6, 6, 5, 6))));
        assertThat(checked.get("automaticityChecks")).hasSize(1);
        assertThat(checked.get("message").asText()).contains("automatic");
        assertThat(status(doPost(API + "/habits/" + id + "/automaticity", u, Map.of("answers", List.of(9, 1, 1, 1))))).isEqualTo(400);
        // the coach turns a repeated reason into a troubleshooting suggestion
        JsonNode recs = data(doPost(API + "/coach/recommendations/refresh", u, null));
        assertThat(recs.toString()).contains("keeps slipping");
    }

    @Test
    void parkItNoteIsOfferedWhenResumingTheSameTask() throws Exception {
        clock.set(Instant.parse("2026-12-03T09:00:00Z"));
        TestUser u = register("ev2");
        String task = data(doPost(API + "/tasks", u, Map.of("title", "Write chapter 2", "priority", 1))).get("id").asText();
        String s = data(doPost(API + "/focus/sessions", u, Map.of("taskId", task, "intention", "Draft section 2.1", "mode", "TIMER",
                "plannedMinutes", 25, "ritualDone", true, "depth", "DEEP"))).get("id").asText();
        // a thought is parked in the inbox instead of acted on
        JsonNode cap = data(doPost(API + "/focus/sessions/" + s + "/distractions", u,
                Map.of("category", "THOUGHT", "actedOn", false, "minutesLost", 0, "note", "Email the editor", "toInbox", true)));
        assertThat(cap.get("inboxTaskId").isNull()).isFalse();
        assertThat(data(doGet(API + "/tasks", u)).toString()).contains("Email the editor");
        clock.advance(Duration.ofMinutes(25));
        doPost(API + "/focus/sessions/" + s + "/complete", u, Map.of("outcome", "PARTLY", "markTaskDone", false,
                "parkNote", "Stopped at the second example; next: write the summary paragraph"));
        JsonNode hint = data(doGet(API + "/focus/resume-hint?taskId=" + task, u));
        assertThat(hint.get("parkNote").asText()).contains("summary paragraph");
        JsonNode stats = data(doGet(API + "/focus/stats?days=7", u));
        assertThat(stats.get("deepMinutes").asInt()).isEqualTo(25);
        assertThat(stats.get("ritualSessions").asInt()).isEqualTo(1);
    }

    @Test
    void goalWoopFieldsHighlightAndWeeklyStopDoingDecisions() throws Exception {
        clock.set(Instant.parse("2026-12-03T10:00:00Z"));
        TestUser u = register("ev3");
        Map<String, Object> g = new HashMap<>(Map.of("level", "YEARLY", "title", "Run 10 km", "category", "HEALTH", "priority", 1, "difficulty", 3,
                "obstacle", "Rainy evenings", "ifThenPlan", "If it rains, I do the indoor workout", "motivationType", "EXTERNAL"));
        String goal = data(doPost(API + "/goals", u, g)).get("id").asText();
        JsonNode gd = data(doGet(API + "/goals/" + goal, u));
        assertThat(gd.get("ifThenPlan").asText()).contains("indoor");
        assertThat(data(doPost(API + "/coach/recommendations/refresh", u, null)).toString()).contains("Check the why");

        doPut(API + "/journal/daily/2026-12-03", u, Map.of("accomplished", "x", "highlightDone", "YES"));
        assertThat(data(doGet(API + "/journal/daily/2026-12-03", u)).get("entry").get("highlightDone").asText()).isEqualTo("YES");
        assertThat(data(doGet(API + "/reviews/weekly/2026-12-03", u)).get("numbers").get("highlightsDone").asInt()).isEqualTo(1);

        String habit = data(doPost(API + "/habits", u, Map.of("kind", "BUILD", "title", "Stretch", "difficulty", 1, "schedule", "DAILY",
                "daysMask", 127, "reminderEnabled", false, "identityStatement", "I am someone who moves every day"))).get("id").asText();
        doPost(API + "/habits/" + habit + "/logs", u, Map.of("date", "2026-12-02", "status", "DONE"));
        JsonNode weekly = data(doGet(API + "/reviews/weekly/2026-12-03", u));
        assertThat(weekly.get("identityEvidence").get(0).get("evidence").asInt()).isEqualTo(1);
        JsonNode saved = data(doPut(API + "/reviews/weekly/2026-12-03", u, Map.of("wins", "ran twice",
                "decisions", List.of(Map.of("type", "HABIT", "id", habit, "title", "Stretch", "decision", "PAUSE"),
                        Map.of("type", "GOAL", "id", goal, "title", "Run 10 km", "decision", "KEEP")))));
        assertThat(saved.get("review").get("decisions")).hasSize(2);
        assertThat(data(doGet(API + "/habits/" + habit, u)).get("status").asText()).isEqualTo("PAUSED");
        assertThat(data(doGet(API + "/goals/" + goal, u)).get("status").asText()).isEqualTo("ACTIVE");
    }

    @Test
    void behaviourPlanInvertedLawsAndOneTimeActions() throws Exception {
        TestUser u = register("ev4");
        String plan = data(doPost(API + "/behavior/plans", u, Map.of("behavior", "Late-night scrolling", "hideCue", "Phone charges in the kitchen",
                "reframe", "Sleep is what makes tomorrow good", "consequence", "Tell my partner when I slip", "severity", 2, "step", 1))).get("id").asText();
        JsonNode p = data(doPost(API + "/behavior/plans/" + plan + "/actions", u, Map.of("description", "Delete the app from the home screen")));
        assertThat(p.get("hideCue").asText()).contains("kitchen");
        String action = p.get("actions").get(0).get("id").asText();
        assertThat(data(doPost(API + "/behavior/actions/" + action + "/done", u, Map.of("done", true))).get("actions").get(0).get("doneAt").isNull()).isFalse();
        assertThat(data(doDelete(API + "/behavior/actions/" + action, u)).get("actions")).isEmpty();
    }

    @Test
    void finishedModulesGetSpacedReviews() throws Exception {
        clock.set(Instant.parse("2026-12-03T10:00:00Z"));
        TestUser u = register("ev5");
        JsonNode path = data(doPost(API + "/academy/paths", u, Map.of("title", "Custom", "currentLevel", 0, "targetLevel", 1, "weeklyMinutes", 60)));
        String pathId = path.get("id").asText();
        JsonNode withModule = data(doPost(API + "/academy/paths/" + pathId + "/modules", u, Map.of("title", "Basics", "level", 1,
                "checks", List.of("Can you explain X?"))));
        String moduleId = withModule.get("modules").get(0).get("id").asText();
        JsonNode withItem = data(doPost(API + "/academy/modules/" + moduleId + "/items", u, Map.of("kind", "EXERCISE", "title", "Do X")));
        String item = withItem.get("modules").get(0).get("items").get(0).get("id").asText();
        doPost(API + "/academy/items/" + item + "/status", u, Map.of("status", "DONE"));
        assertThat(data(doGet(API + "/academy/reviews", u)).get("due")).isEmpty();
        clock.advance(Duration.ofDays(1));
        JsonNode due = data(doGet(API + "/academy/reviews", u));
        assertThat(due.get("due")).hasSize(1);
        assertThat(due.get("due").get(0).get("checks").get(0).asText()).isEqualTo("Can you explain X?");
        JsonNode after = data(doPost(API + "/academy/reviews/" + due.get("due").get(0).get("id").asText(), u, Map.of("recall", "HARD")));
        assertThat(after.get("due")).isEmpty();
        // HARD pulls the next round to within two days (instead of day 3 after finishing -> still day 3 here, so <= +2 from now)
        assertThat(after.get("upcoming").get(0).get("dueDate").asText()).isEqualTo("2026-12-06");
    }
}
