package com.momentum.onboarding;

import com.momentum.academy.AcademyDtos.PathRequest;
import com.momentum.academy.AcademyService;
import com.momentum.behavior.BehaviorDtos;
import com.momentum.behavior.BehaviorService;
import com.momentum.common.Db;
import com.momentum.common.error.ApiException;
import com.momentum.goal.GoalDtos.GoalRequest;
import com.momentum.goal.GoalService;
import com.momentum.habit.HabitDtos.HabitRequest;
import com.momentum.habit.HabitService;
import com.momentum.identity.service.UserProvisioningService;
import com.momentum.onboarding.OnboardingDtos.OnboardingRequest;
import com.momentum.user.domain.User;
import com.momentum.user.domain.UserSettings;
import com.momentum.user.repository.UserRepository;
import com.momentum.user.repository.UserSettingsRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Progressive onboarding: only the essentials (what to work on, one goal, one habit to build, one to reduce, one
 * skill, a rough routine). Everything else is learned later from real use. The answers become a small starter plan
 * the user can change at any time - nothing is created that the user didn't name.
 */
@Service
public class OnboardingService {

    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final UserSettingsRepository settingsRepo;
    private final GoalService goals;
    private final HabitService habits;
    private final BehaviorService behavior;
    private final AcademyService academy;
    private final Clock clock;

    public OnboardingService(JdbcTemplate jdbc, UserRepository users, UserSettingsRepository settingsRepo, GoalService goals,
                             HabitService habits, BehaviorService behavior, AcademyService academy, Clock clock) {
        this.jdbc = jdbc;
        this.users = users;
        this.settingsRepo = settingsRepo;
        this.goals = goals;
        this.habits = habits;
        this.behavior = behavior;
        this.academy = academy;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> get(String userId) {
        return Db.one(jdbc, """
                SELECT focus_areas AS "focusAreas", main_goal AS "mainGoal", struggles, distractions, habit_to_build AS "habitToBuild",
                       habit_to_reduce AS "habitToReduce", skill_to_learn AS "skillToLearn", updated_at AS "updatedAt"
                FROM user_onboarding WHERE user_id = ?""", userId).orElse(null);
    }

    @Transactional
    public Map<String, Object> complete(String userId, OnboardingRequest r) {
        User u = users.findById(userId).orElseThrow();
        Instant now = clock.instant();
        UserSettings s = settingsRepo.findById(userId).orElseThrow();
        if (r.timezone() != null && !r.timezone().isBlank()) {
            s.setTimezone(UserProvisioningService.safeZone(r.timezone()));
        }
        s.setWakeMinute(r.wakeMinute());
        s.setSleepMinute(r.sleepMinute());
        s.setWorkStartMinute(r.workStartMinute());
        s.setWorkEndMinute(r.workEndMinute());
        s.setDailyGrowthMinutes(r.dailyGrowthMinutes());
        s.setCoachingStyle(r.coachingStyle());
        boolean shortAttention = r.struggles() != null && r.struggles().contains("SHORT_ATTENTION");
        s.setDefaultFocusMinutes(shortAttention ? 15 : 25);
        s.setUpdatedAt(now);

        Db.update(jdbc, """
                INSERT INTO user_onboarding (user_id, focus_areas, main_goal, struggles, distractions, habit_to_build, habit_to_reduce,
                    skill_to_learn, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)
                ON CONFLICT (user_id) DO UPDATE SET focus_areas = EXCLUDED.focus_areas, main_goal = EXCLUDED.main_goal,
                    struggles = EXCLUDED.struggles, distractions = EXCLUDED.distractions, habit_to_build = EXCLUDED.habit_to_build,
                    habit_to_reduce = EXCLUDED.habit_to_reduce, skill_to_learn = EXCLUDED.skill_to_learn, updated_at = EXCLUDED.updated_at""",
                userId, String.join(",", r.focusAreas()), Db.blankToNull(r.mainGoal()), join(r.struggles()), join(r.distractions()),
                Db.blankToNull(r.habitToBuild()), Db.blankToNull(r.habitToReduce()), Db.blankToNull(r.skillTrack()), now, now);

        List<Map<String, Object>> steps = new ArrayList<>();
        Map<String, Object> created = new LinkedHashMap<>();
        String goalId = null;
        if (Db.blankToNull(r.mainGoal()) != null) {
            Map<String, Object> g = goals.create(userId, new GoalRequest(null, "LONG_TERM", r.mainGoal().trim(), null, Db.blankToNull(r.goalWhy()), null, null, null, null,
                    r.goalCategory() == null ? "PERSONAL" : r.goalCategory(), 1, 3, null, null, null, null));
            goalId = (String) g.get("id");
            created.put("goalId", goalId);
            steps.add(step("Break your goal into milestones", "Open \"" + r.mainGoal().trim() + "\" and add 2-4 milestones, then one task for this week.",
                    "/goals/" + goalId));
        }
        if (Db.blankToNull(r.habitToBuild()) != null) {
            Map<String, Object> h = habits.create(userId, new HabitRequest("BUILD", r.habitToBuild().trim(), null, Db.blankToNull(r.habitCue()), null, null, null, null,
                    null, null, null, null, Db.blankToNull(r.habitMinimum()) == null ? "A two-minute version of it" : r.habitMinimum().trim(),
                    null, null, "If I miss a day, I'll do the two-minute version the next day.", 2, "DAILY", 127, null, null, null, false,
                    goalId, null, null));
            created.put("habitId", h.get("id"));
            steps.add(step("Do the smallest version of your habit today", "Log \"" + r.habitToBuild().trim()
                    + "\" even if you only do the minimum - showing up is what builds it.", "/habits"));
        }
        if (Db.blankToNull(r.habitToReduce()) != null) {
            Map<String, Object> h = habits.create(userId, new HabitRequest("REDUCE", r.habitToReduce().trim(), null, null, null, null, null, null,
                    r.habitToReduce().trim(), null, null, null, null, null, null, "A slip is information, not failure.", 3, "DAILY", 127,
                    null, null, null, false, null, null, null));
            Map<String, Object> p = behavior.create(userId, new BehaviorDtos.PlanRequest(r.habitToReduce().trim(), (String) h.get("id"), null, null, null, null, null,
                    null, null, null, null, null, null, 2, 1, null));
            created.put("behaviorPlanId", p.get("id"));
            steps.add(step("Understand the habit you want to reduce", "Walk through the behaviour plan: when it happens, what it gives you, "
                    + "and one small replacement.", "/behavior/" + p.get("id")));
        }
        // checked first: an exception from another transactional bean would mark this whole transaction rollback-only
        if (Db.blankToNull(r.skillTrack()) != null && Db.count(jdbc, "SELECT count(*) FROM skill_tracks WHERE code = ?", r.skillTrack()) > 0) {
            {
                Map<String, Object> t = academy.track(r.skillTrack());
                Map<String, Object> p = academy.createPath(userId, new PathRequest(r.skillTrack(), goalId, (String) t.get("title"), null,
                        r.skillLevel() == null ? 0 : r.skillLevel(), Math.max(3, (r.skillLevel() == null ? 0 : r.skillLevel()) + 1),
                        Math.max(60, r.dailyGrowthMinutes() * 5)));
                created.put("learningPathId", p.get("id"));
                steps.add(step("Start your learning path", "Your roadmap is ready. Do the first item in a focused session.", "/academy/paths/" + p.get("id")));
            }
        }
        steps.add(step("Run your first focus session", "Pick one small task and focus for " + (shortAttention ? 15 : 25)
                + " minutes. If you get distracted, tap \"Distracted\" and return - no judgement.", "/focus"));
        steps.add(step("Plan tomorrow tonight", "At the end of the day, a 3-minute review drafts tomorrow's plan for you.", "/review/daily"));
        if (r.distractions() != null && r.distractions().stream().anyMatch(d -> List.of("SOCIAL_MEDIA", "VIDEO", "BROWSING").contains(d))) {
            steps.add(step("Add your distracting sites", "Put them on your distraction list; the optional browser extension can block them during focus.",
                    "/distractions"));
        }
        u.setOnboarded(true);
        u.setUpdatedAt(now);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("created", created);
        out.put("firstSteps", steps);
        out.put("note", "This is a starting point, not a contract. Change anything at any time - and expect a new habit to take weeks "
                + "to months to feel automatic, not 21 days.");
        return out;
    }

    private static String join(List<String> l) {
        return l == null || l.isEmpty() ? null : String.join(",", l);
    }

    private static Map<String, Object> step(String title, String detail, String link) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("title", title);
        m.put("detail", detail);
        m.put("link", link);
        return m;
    }
}
