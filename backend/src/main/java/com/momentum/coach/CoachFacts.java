package com.momentum.coach;

import com.momentum.common.Db;
import com.momentum.goal.GoalService;
import com.momentum.habit.HabitService;
import com.momentum.user.domain.UserSettings;
import com.momentum.user.service.SettingsService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Collects the facts the coach is allowed to use - aggregates from the user's own records only. Private free text
 * (journal entries, slip notes, AI chats) is deliberately NOT included.
 */
@Component
public class CoachFacts {

    private final JdbcTemplate jdbc;
    private final SettingsService settings;
    private final HabitService habits;
    private final GoalService goals;
    private final Clock clock;

    public CoachFacts(JdbcTemplate jdbc, SettingsService settings, HabitService habits, GoalService goals, Clock clock) {
        this.jdbc = jdbc;
        this.settings = settings;
        this.habits = habits;
        this.goals = goals;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    @SuppressWarnings("unchecked")
    public Map<String, Object> collect(String userId) {
        LocalDate today = settings.today(userId);
        UserSettings s = settings.entity(userId);
        Map<String, Object> f = new LinkedHashMap<>();
        f.put("today", today);
        f.put("localMinute", clock.instant().atZone(s.zone()).getHour() * 60 + clock.instant().atZone(s.zone()).getMinute());
        f.put("dayOfWeek", today.getDayOfWeek().getValue());
        f.put("style", s.getCoachingStyle());
        f.put("wakeMinute", s.getWakeMinute());
        f.put("sleepMinute", s.getSleepMinute());
        f.put("dailyGrowthMinutes", s.getDailyGrowthMinutes());
        f.put("name", Db.one(jdbc, "SELECT display_name AS n FROM user_profiles WHERE user_id = ?", userId).map(r -> r.get("n")).orElse("there"));

        f.put("focus14", Db.one(jdbc, """
                SELECT coalesce(sum(focused_seconds),0) / 60 AS minutes, count(*) FILTER (WHERE status = 'COMPLETED') AS completed,
                       count(*) AS sessions, coalesce(round(avg(focused_seconds) FILTER (WHERE status = 'COMPLETED') / 60.0, 1), 0) AS "avgMinutes",
                       count(DISTINCT local_date) AS days
                FROM focus_sessions WHERE user_id = ? AND local_date > ? AND status IN ('COMPLETED','ABANDONED')""", userId, today.minusDays(14)).orElseThrow());
        f.put("interruptions14", Db.count(jdbc, """
                SELECT count(*) FROM distraction_events WHERE user_id = ? AND session_id IS NOT NULL AND local_date > ?""", userId, today.minusDays(14)));
        f.put("bestHour", Db.one(jdbc, """
                SELECT start_minute / 60 AS hour, count(*) AS n FROM focus_sessions WHERE user_id = ? AND status = 'COMPLETED'
                  AND local_date > ? AND (quality IS NULL OR quality >= 3) GROUP BY 1 HAVING count(*) >= 3 ORDER BY sum(focused_seconds) DESC LIMIT 1""",
                userId, today.minusDays(30)).orElse(null));
        f.put("topDistractions", Db.list(jdbc, """
                SELECT d.category, c.label, count(*) AS count FROM distraction_events d JOIN distraction_categories c ON c.code = d.category
                WHERE d.user_id = ? AND d.local_date > ? GROUP BY d.category, c.label ORDER BY 3 DESC LIMIT 3""", userId, today.minusDays(14)));
        f.put("blockedSites", Db.list(jdbc, "SELECT pattern FROM distraction_items WHERE user_id = ? AND kind = 'WEBSITE' AND enabled", userId)
                .stream().map(r -> (String) r.get("pattern")).toList());
        f.put("focusHeavyDays", Db.count(jdbc, """
                SELECT count(*) FROM (SELECT local_date FROM focus_sessions WHERE user_id = ? AND local_date > ? AND status IN ('COMPLETED','ABANDONED')
                GROUP BY local_date HAVING sum(focused_seconds) > 6 * 3600) x""", userId, today.minusDays(7)));

        f.put("planToday", Db.one(jdbc, "SELECT main_outcome AS \"mainOutcome\", committed_at AS \"committedAt\", planned_focus_minutes AS planned FROM daily_plans WHERE user_id = ? AND plan_date = ?",
                userId, today).orElse(null));
        f.put("planVsActual", Db.one(jdbc, """
                SELECT count(*) AS days, coalesce(sum(p.planned_focus_minutes), 0) AS planned,
                       coalesce(sum((SELECT coalesce(sum(focused_seconds),0) / 60 FROM focus_sessions f WHERE f.user_id = p.user_id
                           AND f.local_date = p.plan_date AND f.status IN ('COMPLETED','ABANDONED'))), 0) AS actual
                FROM daily_plans p WHERE p.user_id = ? AND p.plan_date BETWEEN ? AND ? AND p.planned_focus_minutes > 0""",
                userId, today.minusDays(7), today.minusDays(1)).orElseThrow());

        f.put("habits", ((List<Map<String, Object>>) habits.list(userId, false).get("habits")).stream()
                .filter(h -> "ACTIVE".equals(h.get("status"))).map(h -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", h.get("id"));
                    m.put("title", h.get("title"));
                    m.put("kind", h.get("kind"));
                    m.put("minimumAction", h.get("minimumAction"));
                    m.put("recoveryPlan", h.get("recoveryPlan"));
                    m.put("missedYesterday", h.get("missedYesterday"));
                    m.put("dueToday", h.get("dueToday"));
                    m.put("todayStatus", h.get("todayStatus"));
                    m.put("stats", h.get("stats"));
                    return m;
                }).toList());
        Map<String, Object> goalList = goals.list(userId, false);
        f.put("activeTopGoals", goalList.get("activeTopLevel"));
        f.put("goals", ((List<Map<String, Object>>) goalList.get("goals")).stream().filter(g -> "ACTIVE".equals(g.get("status")))
                .map(g -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", g.get("id"));
                    m.put("title", g.get("title"));
                    m.put("level", g.get("level"));
                    m.put("progress", g.get("progress"));
                    m.put("pace", g.get("pace"));
                    m.put("milestonesTotal", g.get("milestonesTotal"));
                    m.put("tasksTotal", g.get("tasksTotal"));
                    return m;
                }).toList());
        f.put("goalsWithoutAction", Db.list(jdbc, """
                SELECT g.id, g.title FROM goals g WHERE g.user_id = ? AND g.status = 'ACTIVE' AND g.level <> 'VISION'
                  AND NOT EXISTS (SELECT 1 FROM tasks t WHERE t.goal_id = g.id AND t.status IN ('TODO','IN_PROGRESS'))
                  AND NOT EXISTS (SELECT 1 FROM habits h WHERE h.goal_id = g.id AND h.status = 'ACTIVE')
                  AND NOT EXISTS (SELECT 1 FROM learning_paths p WHERE p.goal_id = g.id AND p.status = 'ACTIVE')
                  AND NOT EXISTS (SELECT 1 FROM goals c WHERE c.parent_id = g.id AND c.status = 'ACTIVE')
                  AND NOT EXISTS (SELECT 1 FROM goal_milestones m WHERE m.goal_id = g.id AND m.done_at IS NULL)
                LIMIT 3""", userId));

        f.put("learning14", Db.one(jdbc, """
                SELECT coalesce(sum(minutes),0) AS minutes, coalesce(sum(minutes) FILTER (WHERE activity IN ('VIDEO','READING')),0) AS passive
                FROM learning_sessions WHERE user_id = ? AND local_date > ?""", userId, today.minusDays(14)).orElseThrow());
        f.put("stalePaths", Db.list(jdbc, """
                SELECT p.id, p.title FROM learning_paths p WHERE p.user_id = ? AND p.status = 'ACTIVE'
                  AND NOT EXISTS (SELECT 1 FROM learning_sessions s WHERE s.path_id = p.id AND s.local_date > ?) LIMIT 2""", userId, today.minusDays(7)));
        f.put("activePaths", Db.list(jdbc, "SELECT id, title, current_level AS level, target_level AS target FROM learning_paths WHERE user_id = ? AND status = 'ACTIVE'", userId));

        f.put("lateEntertainmentDays", Db.count(jdbc, """
                SELECT count(DISTINCT (e.started_at AT TIME ZONE ?)::date) FROM time_entries e JOIN activity_categories c ON c.id = e.category_id
                WHERE e.user_id = ? AND c.kind = 'ENTERTAINMENT' AND e.started_at > ?
                  AND extract(hour FROM e.started_at AT TIME ZONE ?) * 60 + extract(minute FROM e.started_at AT TIME ZONE ?) >= ?""",
                s.getTimezone(), userId, clock.instant().minusSeconds(7 * 86400), s.getTimezone(), s.getTimezone(), Math.max(0, s.getSleepMinute() - 90)));
        f.put("entertainment7", Db.count(jdbc, """
                SELECT coalesce(sum(extract(epoch FROM (e.ended_at - e.started_at))),0)::bigint / 60 FROM time_entries e
                JOIN activity_categories c ON c.id = e.category_id WHERE e.user_id = ? AND c.kind = 'ENTERTAINMENT' AND e.ended_at IS NOT NULL
                  AND e.started_at > ?""", userId, clock.instant().minusSeconds(7 * 86400)));
        f.put("behaviorPlans", Db.list(jdbc, """
                SELECT p.id, p.behavior, p.support_suggested AS "supportSuggested",
                       (SELECT count(*) FROM replacement_behaviors r WHERE r.plan_id = p.id) AS replacements,
                       (SELECT count(*) FROM behavior_events e WHERE e.plan_id = p.id AND NOT e.resisted AND e.local_date > ?) AS "slips7"
                FROM behavior_plans p WHERE p.user_id = ? AND p.status = 'ACTIVE'""", today.minusDays(7), userId));
        f.put("dayOfMonth", today.getDayOfMonth());
        f.put("reviewsDue", Db.count(jdbc, "SELECT count(*) FROM learning_reviews WHERE user_id = ? AND done_at IS NULL AND due_date <= ?", userId, today));
        f.put("externalGoals", Db.list(jdbc, """
                SELECT id, title FROM goals WHERE user_id = ? AND status = 'ACTIVE' AND motivation_type = 'EXTERNAL' LIMIT 2""", userId));
        f.put("lapsedHabits", Db.list(jdbc, """
                SELECT h.id, h.title, h.minimum_action AS "minimumAction" FROM habits h
                WHERE h.user_id = ? AND h.status = 'ACTIVE' AND h.kind = 'BUILD' AND h.start_date < ?
                  AND NOT EXISTS (SELECT 1 FROM habit_logs l WHERE l.habit_id = h.id AND l.status IN ('DONE','PARTIAL') AND l.log_date > ?)
                LIMIT 2""", userId, today.minusDays(7), today.minusDays(7)));
        f.put("missPatterns", Db.list(jdbc, """
                SELECT h.id, h.title, h.minimum_action AS "minimumAction", h.motivation, l.miss_reason AS reason, count(*) AS count
                FROM habit_logs l JOIN habits h ON h.id = l.habit_id
                WHERE l.user_id = ? AND l.miss_reason IS NOT NULL AND l.log_date > ? AND h.status = 'ACTIVE'
                GROUP BY h.id, h.title, h.minimum_action, h.motivation, l.miss_reason HAVING count(*) >= 2 ORDER BY 6 DESC LIMIT 2""",
                userId, today.minusDays(14)));
        f.put("ritual", Db.one(jdbc, """
                SELECT count(*) FILTER (WHERE ritual_done) AS "withRitual", count(*) FILTER (WHERE NOT ritual_done) AS "withoutRitual",
                       avg(quality) FILTER (WHERE ritual_done) AS "qualityWith", avg(quality) FILTER (WHERE NOT ritual_done) AS "qualityWithout"
                FROM focus_sessions WHERE user_id = ? AND status = 'COMPLETED' AND quality IS NOT NULL AND local_date > ?""",
                userId, today.minusDays(30)).orElseThrow());
        LocalDate monday = today.minusDays(today.getDayOfWeek().getValue() - 1L);
        f.put("weekStart", monday);
        f.put("weeklyReviewDone", Db.count(jdbc, "SELECT count(*) FROM weekly_reviews WHERE user_id = ? AND week_start = ?", userId, monday) > 0);
        f.put("lastWeekReviewDone", Db.count(jdbc, "SELECT count(*) FROM weekly_reviews WHERE user_id = ? AND week_start = ?", userId, monday.minusDays(7)) > 0);
        return f;
    }
}
