package com.momentum.growth;

import com.momentum.common.ApiResponse;
import com.momentum.common.Db;
import com.momentum.habit.HabitMath;
import com.momentum.habit.HabitService;
import com.momentum.security.CurrentUser;
import com.momentum.user.service.SettingsService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The Growth Garden: one plant per active habit and learning path whose growth stage (0-5) is derived from real
 * records - repetitions for habits, finished/mastered work for skills. Plus level, achievements, personal bests and a
 * personal weekly challenge based on the user's own recent average (never on other people).
 */
@RestController
@RequestMapping("/api/v1/growth")
public class GrowthController {

    private final JdbcTemplate jdbc;
    private final HabitService habits;
    private final SettingsService settings;

    public GrowthController(JdbcTemplate jdbc, HabitService habits, SettingsService settings) {
        this.jdbc = jdbc;
        this.habits = habits;
        this.settings = settings;
    }

    /** Habit plant stage by kept repetitions: 0 seed, 1 at 1, 2 at 7, 3 at 21, 4 at 45, 5 at 66+ (a typical formation range). */
    static int habitStage(int repetitions) {
        int[] th = {1, 7, 21, 45, 66};
        int s = 0;
        for (int t : th) {
            if (repetitions >= t) {
                s++;
            }
        }
        return s;
    }

    /** Skill plant stage: share of items done (up to 3) plus mastered modules (up to 2). */
    static int skillStage(long itemsDone, long itemsTotal, long mastered, long modules) {
        int s = itemsTotal == 0 ? 0 : (int) Math.min(3, Math.floor(itemsDone * 3.0 / itemsTotal + (itemsDone > 0 ? 1 : 0)));
        if (modules > 0) {
            s += (int) Math.min(2, Math.floor(mastered * 2.0 / modules));
        }
        return Math.min(5, s);
    }

    @GetMapping
    @Transactional(readOnly = true)
    @SuppressWarnings("unchecked")
    public ApiResponse<Map<String, Object>> growth() {
        String userId = CurrentUser.requireId();
        LocalDate today = settings.today(userId);
        long xp = Db.count(jdbc, "SELECT coalesce(sum(xp),0) FROM xp_events WHERE user_id = ?", userId);
        int level = XpService.level(xp);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("enabled", settings.entity(userId).isGamificationEnabled());
        out.put("xp", xp);
        out.put("level", level);
        out.put("levelStartXp", XpService.xpForLevel(level));
        out.put("nextLevelXp", XpService.xpForLevel(level + 1));
        out.put("xpThisWeek", Db.count(jdbc, "SELECT coalesce(sum(xp),0) FROM xp_events WHERE user_id = ? AND local_date > ?", userId, today.minusDays(7)));
        out.put("xpByKind", Db.list(jdbc, "SELECT kind, sum(xp) AS xp FROM xp_events WHERE user_id = ? GROUP BY kind ORDER BY 2 DESC", userId));
        out.put("achievements", Db.list(jdbc, """
                SELECT a.code, a.title, a.description, a.icon, ua.earned_at AS "earnedAt" FROM achievements a
                LEFT JOIN user_achievements ua ON ua.code = a.code AND ua.user_id = ? ORDER BY a.sort_order""", userId));

        List<Map<String, Object>> plants = new ArrayList<>();
        for (Map<String, Object> h : (List<Map<String, Object>>) habits.list(userId, false).get("habits")) {
            HabitMath.Stats st = (HabitMath.Stats) h.get("stats");
            int reps = (int) Db.count(jdbc, "SELECT count(*) FROM habit_logs WHERE habit_id = ? AND status IN ('DONE','PARTIAL')", h.get("id"));
            Map<String, Object> p = new LinkedHashMap<>();
            p.put("type", "HABIT");
            p.put("id", h.get("id"));
            p.put("title", h.get("title"));
            p.put("stage", habitStage(reps));
            p.put("repetitions", reps);
            p.put("consistency", st.consistency());
            p.put("watered", h.get("todayStatus") != null && List.of("DONE", "PARTIAL").contains(h.get("todayStatus")));
            plants.add(p);
        }
        for (Map<String, Object> l : Db.list(jdbc, """
                SELECT p.id, p.title,
                       (SELECT count(*) FROM learning_items i JOIN learning_modules m ON m.id = i.module_id WHERE m.path_id = p.id AND i.status = 'DONE') AS done,
                       (SELECT count(*) FROM learning_items i JOIN learning_modules m ON m.id = i.module_id WHERE m.path_id = p.id) AS total,
                       (SELECT count(*) FROM learning_modules m WHERE m.path_id = p.id AND m.status = 'MASTERED') AS mastered,
                       (SELECT count(*) FROM learning_modules m WHERE m.path_id = p.id) AS modules
                FROM learning_paths p WHERE p.user_id = ? AND p.status IN ('ACTIVE','COMPLETED')""", userId)) {
            Map<String, Object> p = new LinkedHashMap<>();
            p.put("type", "SKILL");
            p.put("id", l.get("id"));
            p.put("title", l.get("title"));
            p.put("stage", skillStage(Db.longVal(l.get("done")), Db.longVal(l.get("total")), Db.longVal(l.get("mastered")), Db.longVal(l.get("modules"))));
            p.put("itemsDone", l.get("done"));
            p.put("modulesMastered", l.get("mastered"));
            plants.add(p);
        }
        out.put("garden", plants);

        Map<String, Object> bests = new LinkedHashMap<>();
        bests.put("longestFocusMinutes", Db.count(jdbc, "SELECT coalesce(max(focused_seconds),0) / 60 FROM focus_sessions WHERE user_id = ? AND status = 'COMPLETED'", userId));
        bests.put("bestFocusDayMinutes", Db.count(jdbc, """
                SELECT coalesce(max(m),0) FROM (SELECT sum(focused_seconds) / 60 AS m FROM focus_sessions WHERE user_id = ?
                  AND status IN ('COMPLETED','ABANDONED') GROUP BY local_date) x""", userId));
        bests.put("bestFocusWeekMinutes", Db.count(jdbc, """
                SELECT coalesce(max(m),0) FROM (SELECT sum(focused_seconds) / 60 AS m FROM focus_sessions WHERE user_id = ?
                  AND status IN ('COMPLETED','ABANDONED') GROUP BY date_trunc('week', local_date)) x""", userId));
        bests.put("totalFocusHours", Db.count(jdbc, "SELECT coalesce(sum(focused_seconds),0) / 3600 FROM focus_sessions WHERE user_id = ? AND status IN ('COMPLETED','ABANDONED')", userId));
        bests.put("habitRepetitions", Db.count(jdbc, "SELECT count(*) FROM habit_logs WHERE user_id = ? AND status IN ('DONE','PARTIAL')", userId));
        out.put("personalBests", bests);

        // Personal weekly challenge: beat your own recent average by a little (10%), not anyone else.
        LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        long avgWeek = Db.count(jdbc, """
                SELECT coalesce(round(avg(m)),0) FROM (SELECT sum(focused_seconds) / 60 AS m FROM focus_sessions WHERE user_id = ?
                  AND status IN ('COMPLETED','ABANDONED') AND local_date >= ? AND local_date < ? GROUP BY date_trunc('week', local_date)) x""",
                userId, monday.minusWeeks(4), monday);
        long target = Math.max(60, Math.round(avgWeek * 1.1 / 15.0) * 15);
        long done = Db.count(jdbc, "SELECT coalesce(sum(focused_seconds),0) / 60 FROM focus_sessions WHERE user_id = ? AND local_date >= ? AND status IN ('COMPLETED','ABANDONED')",
                userId, monday);
        out.put("weeklyChallenge", Map.of("title", "Focus " + target + " minutes this week", "target", target, "progress", done,
                "basis", avgWeek == 0 ? "A gentle starting target." : "About 10% above your recent weekly average (" + avgWeek + " min)."));
        out.put("note", "XP only comes from finished, real actions and is never taken away. Turn gamification off any time in Settings.");
        return ApiResponse.of(out);
    }
}
