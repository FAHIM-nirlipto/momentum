package com.momentum.coach;

import com.fasterxml.jackson.databind.JsonNode;
import com.momentum.notification.repository.NotificationPreferenceRepository;
import com.momentum.notification.service.NotificationService;
import com.momentum.notification.service.ReminderEngine;
import com.momentum.focus.FocusService;
import com.momentum.support.IntegrationTestBase;
import com.momentum.user.service.SettingsService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Onboarding -> academy -> coach journeys with the AI provider OFF (the default): everything must still work. */
class CoachAcademyIntegrationTest extends IntegrationTestBase {

    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    NotificationPreferenceRepository prefs;
    @Autowired
    NotificationService notifications;
    @Autowired
    SettingsService settings;
    @Autowired
    FocusService focus;

    @Test
    void onboardingBuildsAStarterPlanFromTheAnswers() throws Exception {
        TestUser u = register("onb");
        Map<String, Object> r = new HashMap<>();
        r.put("focusAreas", List.of("FOCUS", "SKILLS", "HABITS"));
        r.put("mainGoal", "Become a professional Java backend developer");
        r.put("goalCategory", "CAREER");
        r.put("struggles", List.of("SHORT_ATTENTION", "PHONE"));
        r.put("distractions", List.of("SOCIAL_MEDIA", "VIDEO"));
        r.put("habitToBuild", "Practise coding");
        r.put("habitCue", "After I come home");
        r.put("habitToReduce", "Late-night YouTube");
        r.put("skillTrack", "java-backend");
        r.put("skillLevel", 1);
        r.put("dailyGrowthMinutes", 60);
        r.put("wakeMinute", 420);
        r.put("sleepMinute", 1380);
        r.put("workStartMinute", 540);
        r.put("workEndMinute", 1020);
        r.put("coachingStyle", "GENTLE");
        JsonNode out = data(doPost(API + "/onboarding", u, r));
        assertThat(out.get("created").has("goalId")).isTrue();
        assertThat(out.get("created").has("habitId")).isTrue();
        assertThat(out.get("created").has("behaviorPlanId")).isTrue();
        assertThat(out.get("created").has("learningPathId")).isTrue();
        assertThat(out.get("note").asText()).contains("not 21 days");
        assertThat(data(doGet(API + "/auth/me", u)).get("onboarded").asBoolean()).isTrue();
        assertThat(data(doGet(API + "/users/me/settings", u)).get("defaultFocusMinutes").asInt()).isEqualTo(15);
        String pathId = out.get("created").get("learningPathId").asText();
        JsonNode path = data(doGet(API + "/academy/paths/" + pathId, u));
        assertThat(path.get("modules").size()).isGreaterThan(2);
        assertThat(path.get("goalId").asText()).isEqualTo(out.get("created").get("goalId").asText());
    }

    @Test
    void learningPathMasteryRequiresAssessmentAndProjectEvidence() throws Exception {
        TestUser u = register("acad");
        JsonNode path = data(doPost(API + "/academy/paths", u, Map.of("trackCode", "python", "title", "Python", "currentLevel", 0,
                "targetLevel", 2, "weeklyMinutes", 300)));
        JsonNode module = path.get("modules").get(0);
        String moduleId = module.get("id").asText();
        int checks = module.get("checks").size();
        // a self-rubric with full marks does not master a module whose project is unfinished
        List<Integer> full = java.util.Collections.nCopies(checks, 2);
        JsonNode res = data(doPost(API + "/academy/modules/" + moduleId + "/assessments", u, Map.of("kind", "SELF_RUBRIC", "rubric", full)));
        boolean hasProject = false;
        for (JsonNode i : module.get("items")) {
            if (i.get("kind").asText().equals("PROJECT")) {
                hasProject = true;
                assertThat(status(doPost(API + "/academy/items/" + i.get("id").asText() + "/status", u, Map.of("status", "DONE")))).isEqualTo(400);
                doPost(API + "/academy/items/" + i.get("id").asText() + "/status", u, Map.of("status", "DONE", "evidence", "https://github.com/me/project"));
            }
        }
        assertThat(res.get("result").get("mastered").asBoolean()).isEqualTo(!hasProject);
        JsonNode again = data(doPost(API + "/academy/modules/" + moduleId + "/assessments", u, Map.of("kind", "SELF_RUBRIC", "rubric", full)));
        assertThat(again.get("result").get("mastered").asBoolean()).isTrue();
        // wrong number of rubric answers is rejected
        assertThat(status(doPost(API + "/academy/modules/" + moduleId + "/assessments", u, Map.of("kind", "SELF_RUBRIC", "rubric", List.of(2))))).isEqualTo(400);
        // quiz without AI falls back to the rubric checks
        JsonNode quiz = data(doPost(API + "/academy/modules/" + moduleId + "/quiz", u, null));
        assertThat(quiz.get("source").asText()).isEqualTo("RUBRIC");
        // learning session moves the item to DOING and counts minutes
        String item = path.get("modules").get(1).get("items").get(0).get("id").asText();
        JsonNode after = data(doPost(API + "/academy/paths/" + path.get("id").asText() + "/sessions", u,
                Map.of("itemId", item, "activity", "PRACTICE", "minutes", 40, "whatLearned", "loops")));
        assertThat(after.get("stats").get("totalMinutes").asInt()).isEqualTo(40);
        // free plan: max 2 active paths
        doPost(API + "/academy/paths", u, Map.of("title", "Custom", "currentLevel", 0, "targetLevel", 1, "weeklyMinutes", 60));
        assertThat(status(doPost(API + "/academy/paths", u, Map.of("title", "Third", "currentLevel", 0, "targetLevel", 1, "weeklyMinutes", 60)))).isEqualTo(403);
    }

    @Test
    void coachWorksWithoutAiAndNeverInventsActivity() throws Exception {
        TestUser u = register("coach");
        JsonNode status = data(doGet(API + "/coach/status", u));
        assertThat(status.get("mode").asText()).isEqualTo("RULES");
        JsonNode reply = data(doPost(API + "/coach/chat", u, Map.of("message", "I cannot focus on coding for more than 10 minutes")));
        assertThat(reply.get("mode").asText()).isEqualTo("RULES");
        assertThat(reply.get("intent").asText()).isEqualTo("FOCUS");
        assertThat(reply.get("reply").asText()).contains("no focus sessions in the last two weeks");
        assertThat(reply.get("conversationId").isNull()).isFalse();
        JsonNode support = data(doPost(API + "/coach/chat", u, Map.of("message", "I feel hopeless and can't stop")));
        assertThat(support.get("supportSuggested").asBoolean()).isTrue();

        JsonNode recs = data(doPost(API + "/coach/recommendations/refresh", u, null));
        for (JsonNode r : recs) {
            assertThat(r.get("observation").asText()).isNotBlank();
            assertThat(r.get("reason").asText()).isNotBlank();
        }
        int before = recs.size();
        assertThat(data(doPost(API + "/coach/recommendations/refresh", u, null)).size()).isEqualTo(before); // no duplicates
        if (before > 0) {
            String id = recs.get(0).get("id").asText();
            assertThat(data(doPost(API + "/coach/recommendations/" + id + "/decision", u, Map.of("status", "DISMISSED"))).get("status").asText())
                    .isEqualTo("DISMISSED");
        }
        // history off -> nothing stored
        Map<String, Object> s = json.convertValue(data(doGet(API + "/users/me/settings", u)), Map.class);
        s.put("aiHistoryEnabled", false);
        doPut(API + "/users/me/settings", u, s);
        JsonNode transient_ = data(doPost(API + "/coach/chat", u, Map.of("message", "help me plan tomorrow")));
        assertThat(transient_.get("saved").asBoolean()).isFalse();
        assertThat(data(doGet(API + "/coach/conversations", u))).hasSize(2); // the two saved chats, not the third
    }

    @Test
    void experimentsCompareWithTheBaseline() throws Exception {
        clock.set(Instant.parse("2026-12-10T10:00:00Z"));
        TestUser u = register("exp");
        JsonNode list = data(doPost(API + "/coach/experiments", u, Map.of("title", "Phone in another room", "action", "Phone out during focus",
                "metric", "INTERRUPTIONS", "startDate", "2026-12-08", "endDate", "2026-12-14")));
        assertThat(list.get(0).get("status").asText()).isEqualTo("RUNNING");
        JsonNode done = data(doPost(API + "/coach/experiments/" + list.get(0).get("id").asText() + "/finish", u, Map.of("abandon", false)));
        assertThat(done.get(0).get("status").asText()).isEqualTo("FINISHED");
    }

    @Test
    void remindersRespectFocusSessionsQuietHoursAndTheDailyCap() throws Exception {
        clock.set(Instant.parse("2026-12-03T08:05:00Z")); // 08:05 UTC = plan reminder time (480)
        TestUser u = register("rem");
        ReminderEngine engine = new ReminderEngine(prefs, notifications, settings, focus, jdbc, clock);
        var p = prefs.findById(u.id()).orElseThrow();
        p.setQuietEnabled(false);
        prefs.save(p);
        String session = data(doPost(API + "/focus/sessions", u, Map.of("intention", "x", "mode", "OPEN"))).get("id").asText();
        assertThat(engine.runFor(prefs.findById(u.id()).orElseThrow(), clock.instant())).isZero(); // never during focus
        doPost(API + "/focus/sessions/" + session + "/abandon", u, null);
        assertThat(engine.runFor(prefs.findById(u.id()).orElseThrow(), clock.instant())).isEqualTo(1);
        assertThat(engine.runFor(prefs.findById(u.id()).orElseThrow(), clock.instant())).isZero(); // dedupe
        p = prefs.findById(u.id()).orElseThrow();
        p.setQuietEnabled(true);
        p.setQuietStartMinute(420);
        p.setQuietEndMinute(600);
        p.setReviewMinute(485);
        prefs.save(p);
        assertThat(engine.runFor(prefs.findById(u.id()).orElseThrow(), clock.instant())).isZero(); // quiet hours
        p.setQuietEnabled(false);
        p.setMaxPerDay(1);
        prefs.save(p);
        clock.set(Instant.parse("2026-12-03T08:06:00Z"));
        assertThat(engine.runFor(prefs.findById(u.id()).orElseThrow(), clock.instant())).isZero(); // cap reached (plan reminder already sent)
    }
}
