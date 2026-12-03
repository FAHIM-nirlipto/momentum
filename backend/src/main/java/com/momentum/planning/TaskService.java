package com.momentum.planning;

import com.momentum.common.Db;
import com.momentum.common.Ids;
import com.momentum.common.error.ApiException;
import com.momentum.growth.XpService;
import com.momentum.planning.PlanningDtos.TaskRequest;
import com.momentum.user.service.SettingsService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Personal tasks, optionally linked to a goal / milestone and an activity category. */
@Service
public class TaskService {

    static final String COLUMNS = """
            t.id, t.title, t.notes, t.status, t.priority, t.estimate_minutes AS "estimateMinutes", t.due_date AS "dueDate",
            t.scheduled_date AS "scheduledDate", t.completed_at AS "completedAt", t.goal_id AS "goalId", g.title AS "goalTitle",
            t.milestone_id AS "milestoneId", t.category_id AS "categoryId", c.label AS "categoryLabel", c.color AS "categoryColor",
            (SELECT coalesce(sum(f.focused_seconds),0) / 60 FROM focus_sessions f WHERE f.task_id = t.id
               AND f.status IN ('COMPLETED','ABANDONED')) AS "focusMinutes",
            t.created_at AS "createdAt\"""";
    static final String FROM = " FROM tasks t LEFT JOIN goals g ON g.id = t.goal_id LEFT JOIN activity_categories c ON c.id = t.category_id ";

    private final JdbcTemplate jdbc;
    private final SettingsService settings;
    private final XpService xp;
    private final Clock clock;

    public TaskService(JdbcTemplate jdbc, SettingsService settings, XpService xp, Clock clock) {
        this.jdbc = jdbc;
        this.settings = settings;
        this.xp = xp;
        this.clock = clock;
    }

    /**
     * view: OPEN (not done/cancelled), TODAY (scheduled or due today or overdue, still open), DONE, ALL.
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> list(String userId, String view, String goalId, LocalDate date) {
        LocalDate today = date != null ? date : settings.today(userId);
        StringBuilder sql = new StringBuilder("SELECT " + COLUMNS + FROM + "WHERE t.user_id = ?");
        List<Object> args = new ArrayList<>(List.of(userId));
        switch (view == null ? "OPEN" : view) {
            case "TODAY" -> {
                sql.append(" AND t.status IN ('TODO','IN_PROGRESS') AND (t.scheduled_date <= ? OR t.due_date <= ?)");
                args.add(today);
                args.add(today);
            }
            case "DONE" -> sql.append(" AND t.status = 'DONE'");
            case "ALL" -> { }
            default -> sql.append(" AND t.status IN ('TODO','IN_PROGRESS')");
        }
        if (goalId != null) {
            sql.append(" AND t.goal_id = ?");
            args.add(goalId);
        }
        sql.append(" ORDER BY (t.status IN ('DONE','CANCELLED','SKIPPED')), t.priority, t.scheduled_date NULLS LAST, t.due_date NULLS LAST, t.created_at DESC LIMIT 500");
        return Db.list(jdbc, sql.toString(), args.toArray());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> get(String userId, String id) {
        return Db.one(jdbc, "SELECT " + COLUMNS + FROM + "WHERE t.id = ? AND t.user_id = ?", id, userId)
                .orElseThrow(() -> ApiException.notFound("Task"));
    }

    @Transactional
    public Map<String, Object> create(String userId, TaskRequest r) {
        checkRefs(userId, r);
        String id = Ids.newId();
        Instant now = clock.instant();
        Db.update(jdbc, """
                INSERT INTO tasks (id, user_id, goal_id, milestone_id, category_id, title, notes, status, priority, estimate_minutes,
                    due_date, scheduled_date, created_at, updated_at) VALUES (?,?,?,?,?,?,?,'TODO',?,?,?,?,?,?)""",
                id, userId, r.goalId(), r.milestoneId(), r.categoryId(), r.title().trim(), Db.blankToNull(r.notes()), r.priority(),
                r.estimateMinutes(), r.dueDate(), r.scheduledDate(), now, now);
        return get(userId, id);
    }

    @Transactional
    public Map<String, Object> update(String userId, String id, TaskRequest r) {
        Db.requireOwned(jdbc, "tasks", id, userId, "Task");
        checkRefs(userId, r);
        Db.update(jdbc, """
                UPDATE tasks SET goal_id=?, milestone_id=?, category_id=?, title=?, notes=?, priority=?, estimate_minutes=?, due_date=?,
                    scheduled_date=?, updated_at=? WHERE id=? AND user_id=?""",
                r.goalId(), r.milestoneId(), r.categoryId(), r.title().trim(), Db.blankToNull(r.notes()), r.priority(),
                r.estimateMinutes(), r.dueDate(), r.scheduledDate(), clock.instant(), id, userId);
        return get(userId, id);
    }

    private void checkRefs(String userId, TaskRequest r) {
        Db.requireOwnedOrNull(jdbc, "goals", r.goalId(), userId, "Goal");
        Db.requireOwnedOrNull(jdbc, "goal_milestones", r.milestoneId(), userId, "Milestone");
        if (r.categoryId() != null && Db.count(jdbc,
                "SELECT count(*) FROM activity_categories WHERE id = ? AND (user_id IS NULL OR user_id = ?)", r.categoryId(), userId) == 0) {
            throw ApiException.notFound("Category");
        }
    }

    @Transactional
    public Map<String, Object> setStatus(String userId, String id, String status) {
        Db.requireOwned(jdbc, "tasks", id, userId, "Task");
        Instant now = clock.instant();
        Db.update(jdbc, """
                UPDATE tasks SET status = ?, completed_at = CASE WHEN ? = 'DONE' THEN coalesce(completed_at, ?) ELSE NULL END,
                    updated_at = ? WHERE id = ? AND user_id = ?""", status, status, now, now, id, userId);
        if ("DONE".equals(status)) {
            xp.award(userId, XpService.Kind.TASK, id, 5, settings.today(userId));
        }
        return get(userId, id);
    }

    @Transactional
    public void delete(String userId, String id) {
        Db.requireOwned(jdbc, "tasks", id, userId, "Task");
        Db.update(jdbc, "DELETE FROM tasks WHERE id = ? AND user_id = ?", id, userId);
    }
}
