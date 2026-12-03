package com.momentum.goal;

import com.momentum.common.Db;
import com.momentum.common.Ids;
import com.momentum.common.error.ApiException;
import com.momentum.goal.GoalDtos.DependencyRequest;
import com.momentum.goal.GoalDtos.GoalRequest;
import com.momentum.goal.GoalDtos.MilestoneRequest;
import com.momentum.goal.GoalDtos.ReviewRequest;
import com.momentum.growth.XpService;
import com.momentum.user.service.SettingsService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Goal hierarchy (vision down to weekly outcomes), milestones, dependencies and reviews. Every query is scoped to
 * the owner. Progress and pace are computed by {@link GoalMath}, never stored, so they can't drift.
 */
@Service
public class GoalService {

    /** More active top-level goals than this triggers a gentle "focus on fewer goals" hint. */
    public static final int FOCUS_LIMIT = 3;

    private final JdbcTemplate jdbc;
    private final SettingsService settings;
    private final XpService xp;
    private final Clock clock;

    public GoalService(JdbcTemplate jdbc, SettingsService settings, XpService xp, Clock clock) {
        this.jdbc = jdbc;
        this.settings = settings;
        this.xp = xp;
        this.clock = clock;
    }

    private static final String GOAL_COLUMNS = """
            id, parent_id AS "parentId", level, title, description, why, success_criteria AS "successCriteria", obstacle,
            if_then_plan AS "ifThenPlan", motivation_type AS "motivationType", category,
            status, priority, difficulty, start_date AS "startDate", target_date AS "targetDate",
            estimated_hours AS "estimatedHours", manual_progress AS "manualProgress", completed_at AS "completedAt",
            created_at AS "createdAt", updated_at AS "updatedAt\"""";

    /** All goals of the user (optionally including archived) with computed progress, pace and blocked flag. */
    @Transactional(readOnly = true)
    public Map<String, Object> list(String userId, boolean includeArchived) {
        List<Map<String, Object>> goals = Db.list(jdbc, "SELECT " + GOAL_COLUMNS + " FROM goals WHERE user_id = ?"
                + (includeArchived ? "" : " AND status <> 'ARCHIVED'") + " ORDER BY priority, target_date NULLS LAST, created_at", userId);
        enrich(userId, goals);
        long activeTop = goals.stream().filter(g -> "ACTIVE".equals(g.get("status"))
                && (g.get("parentId") == null) && !"VISION".equals(g.get("level"))).count();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("goals", goals);
        out.put("activeTopLevel", activeTop);
        out.put("focusHint", activeTop > FOCUS_LIMIT
                ? "You have " + activeTop + " active top-level goals. Most people make better progress with " + FOCUS_LIMIT
                  + " or fewer - consider pausing one." : null);
        return out;
    }

    private void enrich(String userId, List<Map<String, Object>> goals) {
        Map<String, int[]> ms = new HashMap<>();
        Db.list(jdbc, """
                SELECT goal_id AS g, count(*) AS t, count(done_at) AS d FROM goal_milestones WHERE user_id = ? GROUP BY goal_id""", userId)
                .forEach(r -> ms.put((String) r.get("g"), new int[]{Db.intVal(r.get("d")), Db.intVal(r.get("t"))}));
        Map<String, int[]> ts = new HashMap<>();
        Db.list(jdbc, """
                SELECT goal_id AS g, count(*) FILTER (WHERE status <> 'CANCELLED') AS t, count(*) FILTER (WHERE status = 'DONE') AS d
                FROM tasks WHERE user_id = ? AND goal_id IS NOT NULL GROUP BY goal_id""", userId)
                .forEach(r -> ts.put((String) r.get("g"), new int[]{Db.intVal(r.get("d")), Db.intVal(r.get("t"))}));
        Map<String, Long> focus = new HashMap<>();
        Db.list(jdbc, """
                SELECT coalesce(f.goal_id, t.goal_id) AS g, sum(f.focused_seconds) AS s FROM focus_sessions f
                LEFT JOIN tasks t ON t.id = f.task_id
                WHERE f.user_id = ? AND f.status IN ('COMPLETED','ABANDONED') GROUP BY 1""", userId)
                .forEach(r -> { if (r.get("g") != null) focus.put((String) r.get("g"), Db.longVal(r.get("s"))); });
        Set<String> doneIds = new HashSet<>();
        Map<String, List<Map<String, Object>>> children = new HashMap<>();
        for (Map<String, Object> g : goals) {
            if ("COMPLETED".equals(g.get("status"))) {
                doneIds.add((String) g.get("id"));
            }
            if (g.get("parentId") != null) {
                children.computeIfAbsent((String) g.get("parentId"), k -> new ArrayList<>()).add(g);
            }
        }
        Map<String, List<String>> deps = new HashMap<>();
        Db.list(jdbc, "SELECT goal_id AS g, depends_on_id AS d FROM goal_dependencies WHERE user_id = ?", userId)
                .forEach(r -> deps.computeIfAbsent((String) r.get("g"), k -> new ArrayList<>()).add((String) r.get("d")));
        LocalDate today = settings.today(userId);
        Map<String, Integer> memo = new HashMap<>();
        for (Map<String, Object> g : goals) {
            String id = (String) g.get("id");
            int p = progressOf(g, ms, ts, children, memo, new HashSet<>());
            int[] m = ms.getOrDefault(id, new int[]{0, 0});
            int[] t = ts.getOrDefault(id, new int[]{0, 0});
            g.put("progress", p);
            g.put("milestonesDone", m[0]);
            g.put("milestonesTotal", m[1]);
            g.put("tasksDone", t[0]);
            g.put("tasksTotal", t[1]);
            g.put("focusMinutes", focus.getOrDefault(id, 0L) / 60);
            LocalDate start = g.get("startDate") instanceof LocalDate s ? s
                    : ((Instant) g.get("createdAt")).atZone(settings.zone(userId)).toLocalDate();
            LocalDate target = (LocalDate) g.get("targetDate");
            g.put("pace", GoalMath.pace((String) g.get("status"), p, start, target, today).name());
            g.put("daysLeft", GoalMath.daysLeft(target, today));
            List<String> blockers = deps.getOrDefault(id, List.of()).stream().filter(d -> !doneIds.contains(d)).toList();
            g.put("dependsOn", deps.getOrDefault(id, List.of()));
            g.put("blocked", !blockers.isEmpty());
            g.put("childCount", children.getOrDefault(id, List.of()).size());
        }
    }

    private int progressOf(Map<String, Object> g, Map<String, int[]> ms, Map<String, int[]> ts,
                           Map<String, List<Map<String, Object>>> children, Map<String, Integer> memo, Set<String> visiting) {
        String id = (String) g.get("id");
        if (memo.containsKey(id)) {
            return memo.get(id);
        }
        if (!visiting.add(id)) {
            return 0;
        }
        List<Integer> childProgress = new ArrayList<>();
        for (Map<String, Object> c : children.getOrDefault(id, List.of())) {
            if (!"ARCHIVED".equals(c.get("status")) && !"DROPPED".equals(c.get("status"))) {
                childProgress.add(progressOf(c, ms, ts, children, memo, visiting));
            }
        }
        int[] m = ms.getOrDefault(id, new int[]{0, 0});
        int[] t = ts.getOrDefault(id, new int[]{0, 0});
        Number manual = (Number) g.get("manualProgress");
        int p = GoalMath.progress((String) g.get("status"), manual == null ? null : manual.intValue(),
                new GoalMath.Components(m[0], m[1], t[0], t[1], childProgress));
        memo.put(id, p);
        return p;
    }

    /** Nested tree (vision at the roots). Goals whose parent is archived are shown as roots. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> tree(String userId) {
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> goals = (List<Map<String, Object>>) list(userId, false).get("goals");
        Map<String, Map<String, Object>> byId = new LinkedHashMap<>();
        goals.forEach(g -> {
            g.put("children", new ArrayList<Map<String, Object>>());
            byId.put((String) g.get("id"), g);
        });
        List<Map<String, Object>> roots = new ArrayList<>();
        for (Map<String, Object> g : goals) {
            Map<String, Object> parent = g.get("parentId") == null ? null : byId.get(g.get("parentId"));
            if (parent == null) {
                roots.add(g);
            } else {
                @SuppressWarnings("unchecked")
                List<Map<String, Object>> kids = (List<Map<String, Object>>) parent.get("children");
                kids.add(g);
            }
        }
        roots.sort((a, b) -> Integer.compare(GoalMath.rank((String) a.get("level")), GoalMath.rank((String) b.get("level"))));
        return roots;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> get(String userId, String id) {
        Db.requireOwned(jdbc, "goals", id, userId, "Goal");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> all = (List<Map<String, Object>>) list(userId, true).get("goals");
        Map<String, Object> g = all.stream().filter(x -> id.equals(x.get("id"))).findFirst().orElseThrow();
        g.put("milestones", Db.list(jdbc, """
                SELECT id, title, due_date AS "dueDate", done_at AS "doneAt", sort_order AS "sortOrder" FROM goal_milestones
                WHERE goal_id = ? AND user_id = ? ORDER BY sort_order, created_at""", id, userId));
        g.put("children", all.stream().filter(x -> id.equals(x.get("parentId"))).toList());
        g.put("parent", g.get("parentId") == null ? null
                : all.stream().filter(x -> g.get("parentId").equals(x.get("id"))).findFirst().map(GoalService::brief).orElse(null));
        g.put("dependencies", all.stream().filter(x -> ((List<?>) g.get("dependsOn")).contains(x.get("id"))).map(GoalService::brief).toList());
        g.put("tasks", Db.list(jdbc, """
                SELECT id, title, status, priority, due_date AS "dueDate", scheduled_date AS "scheduledDate",
                       milestone_id AS "milestoneId", estimate_minutes AS "estimateMinutes"
                FROM tasks WHERE goal_id = ? AND user_id = ? ORDER BY (status = 'DONE'), priority, created_at""", id, userId));
        g.put("habits", Db.list(jdbc, "SELECT id, title, kind, status FROM habits WHERE goal_id = ? AND user_id = ? AND status <> 'ARCHIVED'", id, userId));
        g.put("learningPaths", Db.list(jdbc, "SELECT id, title, status FROM learning_paths WHERE goal_id = ? AND user_id = ?", id, userId));
        g.put("reviews", Db.list(jdbc, """
                SELECT id, progress, still_relevant AS "stillRelevant", note, created_at AS "createdAt" FROM goal_reviews
                WHERE goal_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 20""", id, userId));
        return g;
    }

    private static Map<String, Object> brief(Map<String, Object> g) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("id", g.get("id"));
        b.put("title", g.get("title"));
        b.put("level", g.get("level"));
        b.put("status", g.get("status"));
        b.put("progress", g.get("progress"));
        return b;
    }

    @Transactional
    public Map<String, Object> create(String userId, GoalRequest r) {
        validate(userId, null, r);
        String id = Ids.newId();
        Instant now = clock.instant();
        Db.update(jdbc, """
                INSERT INTO goals (id, user_id, parent_id, level, title, description, why, success_criteria, obstacle, if_then_plan,
                    motivation_type, category, status, priority, difficulty, start_date, target_date, estimated_hours, manual_progress,
                    created_at, updated_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'ACTIVE',?,?,?,?,?,?,?,?)""",
                id, userId, r.parentId(), r.level(), r.title().trim(), Db.blankToNull(r.description()), Db.blankToNull(r.why()),
                Db.blankToNull(r.successCriteria()), Db.blankToNull(r.obstacle()), Db.blankToNull(r.ifThenPlan()), r.motivationType(), r.category(), r.priority(), r.difficulty(),
                r.startDate() == null ? settings.today(userId) : r.startDate(), r.targetDate(), r.estimatedHours(),
                r.manualProgress(), now, now);
        xp.checkAchievements(userId);
        return get(userId, id);
    }

    @Transactional
    public Map<String, Object> update(String userId, String id, GoalRequest r) {
        Db.requireOwned(jdbc, "goals", id, userId, "Goal");
        validate(userId, id, r);
        Db.update(jdbc, """
                UPDATE goals SET parent_id=?, level=?, title=?, description=?, why=?, success_criteria=?, obstacle=?, if_then_plan=?,
                    motivation_type=?, category=?, priority=?,
                    difficulty=?, start_date=?, target_date=?, estimated_hours=?, manual_progress=?, updated_at=? WHERE id=? AND user_id=?""",
                r.parentId(), r.level(), r.title().trim(), Db.blankToNull(r.description()), Db.blankToNull(r.why()),
                Db.blankToNull(r.successCriteria()), Db.blankToNull(r.obstacle()), Db.blankToNull(r.ifThenPlan()), r.motivationType(),
                r.category(), r.priority(), r.difficulty(), r.startDate(), r.targetDate(),
                r.estimatedHours(), r.manualProgress(), clock.instant(), id, userId);
        return get(userId, id);
    }

    private void validate(String userId, String id, GoalRequest r) {
        if (r.startDate() != null && r.targetDate() != null && r.targetDate().isBefore(r.startDate())) {
            throw ApiException.validation("targetDate", "must not be before the start date");
        }
        if (r.parentId() == null) {
            return;
        }
        if (r.parentId().equals(id)) {
            throw ApiException.validation("parentId", "a goal cannot be its own parent");
        }
        Db.requireOwned(jdbc, "goals", r.parentId(), userId, "Parent goal");
        String parentLevel = jdbc.queryForObject("SELECT level FROM goals WHERE id = ?", String.class, r.parentId());
        if (GoalMath.rank(parentLevel) >= GoalMath.rank(r.level())) {
            throw ApiException.validation("parentId", "the parent must be a bigger goal (e.g. a yearly goal under a long-term goal)");
        }
        // no cycles: walk up from the proposed parent
        String cur = r.parentId();
        int guard = 0;
        while (cur != null && guard++ < 20) {
            if (cur.equals(id)) {
                throw ApiException.validation("parentId", "this would create a loop in the hierarchy");
            }
            List<String> up = jdbc.queryForList("SELECT parent_id FROM goals WHERE id = ?", String.class, cur);
            cur = up.isEmpty() ? null : up.get(0);
        }
    }

    @Transactional
    public Map<String, Object> setStatus(String userId, String id, String status) {
        Db.requireOwned(jdbc, "goals", id, userId, "Goal");
        Instant now = clock.instant();
        Db.update(jdbc, """
                UPDATE goals SET status = ?, completed_at = CASE WHEN ? = 'COMPLETED' THEN coalesce(completed_at, CAST(? AS timestamptz)) ELSE NULL END,
                    archived_at = CASE WHEN ? = 'ARCHIVED' THEN CAST(? AS timestamptz) ELSE NULL END, updated_at = ? WHERE id = ? AND user_id = ?""",
                status, status, now, status, now, now, id, userId);
        if ("COMPLETED".equals(status)) {
            xp.award(userId, XpService.Kind.GOAL, id, 100, settings.today(userId));
        }
        return get(userId, id);
    }

    @Transactional
    public Map<String, Object> addMilestone(String userId, String goalId, MilestoneRequest r) {
        Db.requireOwned(jdbc, "goals", goalId, userId, "Goal");
        int next = (int) Db.count(jdbc, "SELECT coalesce(max(sort_order), -1) + 1 FROM goal_milestones WHERE goal_id = ?", goalId);
        Db.update(jdbc, "INSERT INTO goal_milestones (id, goal_id, user_id, title, due_date, sort_order, created_at) VALUES (?,?,?,?,?,?,?)",
                Ids.newId(), goalId, userId, r.title().trim(), r.dueDate(), next, clock.instant());
        return get(userId, goalId);
    }

    @Transactional
    public Map<String, Object> updateMilestone(String userId, String milestoneId, MilestoneRequest r) {
        Db.requireOwned(jdbc, "goal_milestones", milestoneId, userId, "Milestone");
        Db.update(jdbc, "UPDATE goal_milestones SET title = ?, due_date = ? WHERE id = ? AND user_id = ?",
                r.title().trim(), r.dueDate(), milestoneId, userId);
        return get(userId, goalOfMilestone(milestoneId));
    }

    @Transactional
    public Map<String, Object> toggleMilestone(String userId, String milestoneId, boolean done) {
        Db.requireOwned(jdbc, "goal_milestones", milestoneId, userId, "Milestone");
        Db.update(jdbc, "UPDATE goal_milestones SET done_at = ? WHERE id = ? AND user_id = ?", done ? clock.instant() : null, milestoneId, userId);
        if (done) {
            xp.award(userId, XpService.Kind.MILESTONE, milestoneId, 25, settings.today(userId));
        }
        return get(userId, goalOfMilestone(milestoneId));
    }

    @Transactional
    public Map<String, Object> deleteMilestone(String userId, String milestoneId) {
        Db.requireOwned(jdbc, "goal_milestones", milestoneId, userId, "Milestone");
        String goalId = goalOfMilestone(milestoneId);
        Db.update(jdbc, "DELETE FROM goal_milestones WHERE id = ? AND user_id = ?", milestoneId, userId);
        return get(userId, goalId);
    }

    private String goalOfMilestone(String milestoneId) {
        return jdbc.queryForObject("SELECT goal_id FROM goal_milestones WHERE id = ?", String.class, milestoneId);
    }

    @Transactional
    public Map<String, Object> addDependency(String userId, String goalId, DependencyRequest r) {
        Db.requireOwned(jdbc, "goals", goalId, userId, "Goal");
        Db.requireOwned(jdbc, "goals", r.dependsOnId(), userId, "Goal");
        if (goalId.equals(r.dependsOnId()) || reachable(r.dependsOnId(), goalId)) {
            throw ApiException.validation("dependsOnId", "this dependency would create a cycle");
        }
        Db.update(jdbc, "INSERT INTO goal_dependencies (goal_id, depends_on_id, user_id, created_at) VALUES (?,?,?,?) ON CONFLICT DO NOTHING",
                goalId, r.dependsOnId(), userId, clock.instant());
        return get(userId, goalId);
    }

    /** True when {@code to} is reachable from {@code from} following "depends on" edges. */
    private boolean reachable(String from, String to) {
        Set<String> seen = new HashSet<>();
        List<String> stack = new ArrayList<>(List.of(from));
        while (!stack.isEmpty()) {
            String cur = stack.remove(stack.size() - 1);
            if (cur.equals(to)) {
                return true;
            }
            if (seen.add(cur)) {
                stack.addAll(jdbc.queryForList("SELECT depends_on_id FROM goal_dependencies WHERE goal_id = ?", String.class, cur));
            }
        }
        return false;
    }

    @Transactional
    public Map<String, Object> removeDependency(String userId, String goalId, String dependsOnId) {
        Db.requireOwned(jdbc, "goals", goalId, userId, "Goal");
        Db.update(jdbc, "DELETE FROM goal_dependencies WHERE goal_id = ? AND depends_on_id = ? AND user_id = ?", goalId, dependsOnId, userId);
        return get(userId, goalId);
    }

    @Transactional
    public Map<String, Object> addReview(String userId, String goalId, ReviewRequest r) {
        Map<String, Object> g = get(userId, goalId);
        Db.update(jdbc, "INSERT INTO goal_reviews (id, goal_id, user_id, progress, still_relevant, note, created_at) VALUES (?,?,?,?,?,?,?)",
                Ids.newId(), goalId, userId, g.get("progress"), r.stillRelevant(), Db.blankToNull(r.note()), clock.instant());
        if (r.adjustTargetDate() != null) {
            Db.update(jdbc, "UPDATE goals SET target_date = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                    r.adjustTargetDate(), clock.instant(), goalId, userId);
        }
        return get(userId, goalId);
    }
}
