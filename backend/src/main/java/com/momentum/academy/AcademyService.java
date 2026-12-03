package com.momentum.academy;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.momentum.academy.AcademyDtos.AssessmentRequest;
import com.momentum.academy.AcademyDtos.ItemRequest;
import com.momentum.academy.AcademyDtos.ItemStatusRequest;
import com.momentum.academy.AcademyDtos.ModuleRequest;
import com.momentum.academy.AcademyDtos.PathRequest;
import com.momentum.academy.AcademyDtos.PathUpdateRequest;
import com.momentum.academy.AcademyDtos.SessionRequest;
import com.momentum.billing.BillingService;
import com.momentum.billing.Entitlements;
import com.momentum.coach.AiGateway;
import com.momentum.common.Db;
import com.momentum.common.Ids;
import com.momentum.common.error.ApiException;
import com.momentum.growth.XpService;
import com.momentum.user.service.SettingsService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Skill academy: curated roadmap templates, personal learning paths (modules -> lessons / exercises / projects),
 * learning sessions and assessments.
 *
 * <p>Mastery is never assumed from time spent: a module is MASTERED only with an assessment score of at least
 * {@link #MASTERY_SCORE} AND every project in the module finished with evidence; the path's current level only moves
 * up when all modules up to that level are mastered.
 */
@Service
public class AcademyService {

    public static final int MASTERY_SCORE = 80;
    public static final List<String> LEVEL_NAMES = List.of("None", "Beginner", "Elementary", "Intermediate", "Advanced");

    private final JdbcTemplate jdbc;
    private final SettingsService settings;
    private final XpService xp;
    private final BillingService billing;
    private final AiGateway ai;
    private final ObjectMapper mapper;
    private final Clock clock;

    public AcademyService(JdbcTemplate jdbc, SettingsService settings, XpService xp, BillingService billing, AiGateway ai,
                          ObjectMapper mapper, Clock clock) {
        this.jdbc = jdbc;
        this.settings = settings;
        this.xp = xp;
        this.billing = billing;
        this.ai = ai;
        this.mapper = mapper;
        this.clock = clock;
    }

    // ------------------------------------------------------------------ catalog

    @Transactional(readOnly = true)
    public List<Map<String, Object>> tracks() {
        return Db.list(jdbc, """
                SELECT code, title, summary, category, prerequisites, est_hours AS "estHours",
                       jsonb_array_length(content -> 'modules') AS "moduleCount" FROM skill_tracks ORDER BY category, title""");
    }

    @Transactional(readOnly = true)
    public Map<String, Object> track(String code) {
        return Db.one(jdbc, """
                SELECT code, title, summary, category, prerequisites, est_hours AS "estHours", content FROM skill_tracks WHERE code = ?""", code)
                .map(t -> {
                    try {
                        t.put("content", mapper.readValue((String) t.get("content"), Map.class));
                    } catch (JsonProcessingException e) {
                        throw new IllegalStateException(e);
                    }
                    return t;
                }).orElseThrow(() -> ApiException.notFound("Track"));
    }

    // ------------------------------------------------------------------ paths

    @Transactional(readOnly = true)
    public List<Map<String, Object>> paths(String userId) {
        List<Map<String, Object>> paths = Db.list(jdbc, """
                SELECT p.id, p.track_code AS "trackCode", p.goal_id AS "goalId", p.title, p.why, p.current_level AS "currentLevel",
                       p.target_level AS "targetLevel", p.weekly_minutes AS "weeklyMinutes", p.status, p.created_at AS "createdAt",
                       (SELECT count(*) FROM learning_items i WHERE i.user_id = p.user_id AND i.module_id IN
                            (SELECT id FROM learning_modules WHERE path_id = p.id)) AS "itemsTotal",
                       (SELECT count(*) FROM learning_items i WHERE i.status = 'DONE' AND i.module_id IN
                            (SELECT id FROM learning_modules WHERE path_id = p.id)) AS "itemsDone",
                       (SELECT count(*) FROM learning_modules m WHERE m.path_id = p.id) AS "modulesTotal",
                       (SELECT count(*) FROM learning_modules m WHERE m.path_id = p.id AND m.status = 'MASTERED') AS "modulesMastered",
                       (SELECT coalesce(sum(minutes),0) FROM learning_sessions s WHERE s.path_id = p.id AND s.local_date > ?) AS "minutesThisWeek"
                FROM learning_paths p WHERE p.user_id = ? AND p.status <> 'ARCHIVED' ORDER BY p.status, p.created_at""",
                settings.today(userId).minusDays(7), userId);
        paths.forEach(p -> p.put("next", nextStep(userId, (String) p.get("id"))));
        return paths;
    }

    @Transactional
    public Map<String, Object> createPath(String userId, PathRequest r) {
        long active = Db.count(jdbc, "SELECT count(*) FROM learning_paths WHERE user_id = ? AND status = 'ACTIVE'", userId);
        if (active >= Entitlements.FREE_ACTIVE_PATHS && !billing.has(userId, Entitlements.Feature.UNLIMITED_PATHS)) {
            throw ApiException.forbidden("The free plan keeps " + Entitlements.FREE_ACTIVE_PATHS
                    + " learning paths active at a time - pause one first. (Focusing on fewer skills usually works better anyway.)");
        }
        if (r.targetLevel() <= r.currentLevel()) {
            throw ApiException.validation("targetLevel", "must be above your current level");
        }
        Db.requireOwnedOrNull(jdbc, "goals", r.goalId(), userId, "Goal");
        Map<String, Object> template = r.trackCode() == null ? null : track(r.trackCode());
        String id = Ids.newId();
        Instant now = clock.instant();
        Db.update(jdbc, """
                INSERT INTO learning_paths (id, user_id, track_code, goal_id, title, why, current_level, target_level, weekly_minutes, status,
                    created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,'ACTIVE',?,?)""",
                id, userId, r.trackCode(), r.goalId(), r.title().trim(), Db.blankToNull(r.why()), r.currentLevel(), r.targetLevel(),
                r.weeklyMinutes(), now, now);
        if (template != null) {
            copyTemplate(userId, id, template, r.currentLevel(), r.targetLevel(), now);
        }
        return path(userId, id);
    }

    /**
     * Copies the template's modules. Modules below the user's self-reported level are kept but marked DONE (not
     * MASTERED - they can still be assessed); modules above the target level are left out (the user can add them).
     */
    @SuppressWarnings("unchecked")
    private void copyTemplate(String userId, String pathId, Map<String, Object> template, int current, int target, Instant now) {
        List<Map<String, Object>> modules = (List<Map<String, Object>>) ((Map<String, Object>) template.get("content")).get("modules");
        int seq = 0;
        for (Map<String, Object> m : modules) {
            int level = ((Number) m.get("level")).intValue();
            if (level > target) {
                continue;
            }
            String moduleId = Ids.newId();
            Db.update(jdbc, """
                    INSERT INTO learning_modules (id, path_id, user_id, seq, title, summary, level, checks, status, created_at)
                    VALUES (?,?,?,?,?,?,?,?::jsonb,?,?)""", moduleId, pathId, userId, seq++, m.get("title"), m.get("summary"), level,
                    write(m.getOrDefault("checks", List.of())), level <= current ? "DONE" : "TODO", now);
            int iseq = 0;
            for (Map<String, Object> i : (List<Map<String, Object>>) m.getOrDefault("items", List.of())) {
                Db.update(jdbc, """
                        INSERT INTO learning_items (id, module_id, user_id, seq, kind, title, detail, resource_url, resource_name, est_minutes,
                            status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,'TODO',?)""",
                        Ids.newId(), moduleId, userId, iseq++, i.get("kind"), i.get("title"), i.get("detail"), i.get("resourceUrl"),
                        i.get("resourceName"), i.get("estMinutes") == null ? null : ((Number) i.get("estMinutes")).intValue(), now);
            }
        }
    }

    @Transactional(readOnly = true)
    public Map<String, Object> path(String userId, String id) {
        Map<String, Object> p = Db.one(jdbc, """
                SELECT p.id, p.track_code AS "trackCode", t.title AS "trackTitle", p.goal_id AS "goalId", g.title AS "goalTitle", p.title, p.why,
                       p.current_level AS "currentLevel", p.target_level AS "targetLevel", p.weekly_minutes AS "weeklyMinutes", p.status,
                       p.created_at AS "createdAt"
                FROM learning_paths p LEFT JOIN skill_tracks t ON t.code = p.track_code LEFT JOIN goals g ON g.id = p.goal_id
                WHERE p.id = ? AND p.user_id = ?""", id, userId).orElseThrow(() -> ApiException.notFound("Learning path"));
        List<Map<String, Object>> modules = Db.list(jdbc, """
                SELECT id, seq, title, summary, level, checks, status,
                       (SELECT max(score) FROM assessments a WHERE a.module_id = m.id) AS "bestScore",
                       (SELECT count(*) FROM assessments a WHERE a.module_id = m.id) AS "assessments"
                FROM learning_modules m WHERE path_id = ? ORDER BY seq""", id);
        for (Map<String, Object> m : modules) {
            m.put("checks", readList((String) m.get("checks")));
            m.put("items", Db.list(jdbc, """
                    SELECT id, seq, kind, title, detail, resource_url AS "resourceUrl", resource_name AS "resourceName", est_minutes AS "estMinutes",
                           status, evidence, completed_at AS "completedAt" FROM learning_items WHERE module_id = ? ORDER BY seq""", m.get("id")));
        }
        p.put("levelNames", LEVEL_NAMES);
        p.put("modules", modules);
        p.put("next", nextStep(userId, id));
        p.put("stats", pathStats(userId, id));
        p.put("sessions", Db.list(jdbc, """
                SELECT s.id, s.activity, s.target, s.minutes, s.what_learned AS "whatLearned", s.struggled_with AS "struggledWith", s.difficulty,
                       s.local_date AS "localDate", i.title AS "itemTitle" FROM learning_sessions s LEFT JOIN learning_items i ON i.id = s.item_id
                WHERE s.path_id = ? ORDER BY s.created_at DESC LIMIT 20""", id));
        p.put("assessmentHistory", Db.list(jdbc, """
                SELECT a.id, a.kind, a.score, a.notes, a.taken_at AS "takenAt", m.title AS "moduleTitle" FROM assessments a
                LEFT JOIN learning_modules m ON m.id = a.module_id WHERE a.path_id = ? ORDER BY a.taken_at DESC LIMIT 20""", id));
        return p;
    }

    /** Practice mix and pace: passive-heavy learning is pointed out (watching is not the same as being able to do). */
    private Map<String, Object> pathStats(String userId, String pathId) {
        LocalDate today = settings.today(userId);
        Map<String, Object> s = new LinkedHashMap<>(Db.one(jdbc, """
                SELECT coalesce(sum(minutes),0) AS "totalMinutes",
                       coalesce(sum(minutes) FILTER (WHERE local_date > ?),0) AS "last7Minutes",
                       coalesce(sum(minutes) FILTER (WHERE activity IN ('VIDEO','READING')),0) AS "passiveMinutes",
                       count(*) AS sessions
                FROM learning_sessions WHERE path_id = ?""", today.minusDays(7), pathId).orElseThrow());
        long total = Db.longVal(s.get("totalMinutes"));
        long passive = Db.longVal(s.get("passiveMinutes"));
        s.put("activeShare", total == 0 ? null : Math.round((total - passive) * 100.0 / total));
        s.put("weekly", Db.list(jdbc, """
                SELECT date_trunc('week', local_date)::date AS week, sum(minutes) AS minutes FROM learning_sessions
                WHERE path_id = ? AND local_date > ? GROUP BY 1 ORDER BY 1""", pathId, today.minusDays(84)));
        s.put("struggles", Db.list(jdbc, """
                SELECT struggled_with AS text, local_date AS date FROM learning_sessions WHERE path_id = ? AND struggled_with IS NOT NULL
                ORDER BY created_at DESC LIMIT 5""", pathId));
        s.put("hint", total >= 120 && passive * 100 / total > 60
                ? "Most of your time is reading or watching. Try active recall or a small exercise - it builds skill faster." : null);
        return s;
    }

    /** The single most useful next step: continue what's in progress, assess a finished module, else the next item. */
    @Transactional(readOnly = true)
    public Map<String, Object> nextStep(String userId, String pathId) {
        Optional<Map<String, Object>> doing = Db.one(jdbc, """
                SELECT i.id, i.kind, i.title, m.title AS "moduleTitle" FROM learning_items i JOIN learning_modules m ON m.id = i.module_id
                WHERE m.path_id = ? AND i.status = 'DOING' ORDER BY m.seq, i.seq LIMIT 1""", pathId);
        if (doing.isPresent()) {
            doing.get().put("action", "CONTINUE");
            return doing.get();
        }
        Optional<Map<String, Object>> assess = Db.one(jdbc, """
                SELECT m.id AS "moduleId", m.title AS "moduleTitle" FROM learning_modules m WHERE m.path_id = ? AND m.status <> 'MASTERED'
                  AND NOT EXISTS (SELECT 1 FROM learning_items i WHERE i.module_id = m.id AND i.status IN ('TODO','DOING'))
                  AND EXISTS (SELECT 1 FROM learning_items i WHERE i.module_id = m.id)
                ORDER BY m.seq LIMIT 1""", pathId);
        if (assess.isPresent()) {
            assess.get().put("action", "ASSESS");
            assess.get().put("title", "Check what you can now do in \"" + assess.get().get("moduleTitle") + "\"");
            return assess.get();
        }
        return Db.one(jdbc, """
                SELECT i.id, i.kind, i.title, m.title AS "moduleTitle", 'START' AS action FROM learning_items i
                JOIN learning_modules m ON m.id = i.module_id WHERE m.path_id = ? AND i.status = 'TODO' ORDER BY m.seq, i.seq LIMIT 1""", pathId)
                .orElse(null);
    }

    @Transactional
    public Map<String, Object> updatePath(String userId, String id, PathUpdateRequest r) {
        Db.requireOwned(jdbc, "learning_paths", id, userId, "Learning path");
        Db.requireOwnedOrNull(jdbc, "goals", r.goalId(), userId, "Goal");
        if ("ACTIVE".equals(r.status()) && Db.count(jdbc, "SELECT count(*) FROM learning_paths WHERE user_id = ? AND status = 'ACTIVE' AND id <> ?",
                userId, id) >= Entitlements.FREE_ACTIVE_PATHS && !billing.has(userId, Entitlements.Feature.UNLIMITED_PATHS)) {
            throw ApiException.forbidden("The free plan keeps " + Entitlements.FREE_ACTIVE_PATHS + " learning paths active at a time.");
        }
        Db.update(jdbc, "UPDATE learning_paths SET goal_id=?, title=?, why=?, target_level=?, weekly_minutes=?, status=?, updated_at=? WHERE id=? AND user_id=?",
                r.goalId(), r.title().trim(), Db.blankToNull(r.why()), r.targetLevel(), r.weeklyMinutes(), r.status(), clock.instant(), id, userId);
        return path(userId, id);
    }

    // ------------------------------------------------------------------ modules & items

    @Transactional
    public Map<String, Object> addModule(String userId, String pathId, ModuleRequest r) {
        Db.requireOwned(jdbc, "learning_paths", pathId, userId, "Learning path");
        int seq = (int) Db.count(jdbc, "SELECT coalesce(max(seq), -1) + 1 FROM learning_modules WHERE path_id = ?", pathId);
        Db.update(jdbc, "INSERT INTO learning_modules (id, path_id, user_id, seq, title, summary, level, checks, created_at) VALUES (?,?,?,?,?,?,?,?::jsonb,?)",
                Ids.newId(), pathId, userId, seq, r.title().trim(), Db.blankToNull(r.summary()), r.level(),
                write(r.checks() == null ? List.of() : r.checks()), clock.instant());
        return path(userId, pathId);
    }

    @Transactional
    public Map<String, Object> updateModule(String userId, String moduleId, ModuleRequest r) {
        Db.requireOwned(jdbc, "learning_modules", moduleId, userId, "Module");
        Db.update(jdbc, "UPDATE learning_modules SET title = ?, summary = ?, level = ?, checks = ?::jsonb WHERE id = ? AND user_id = ?",
                r.title().trim(), Db.blankToNull(r.summary()), r.level(), write(r.checks() == null ? List.of() : r.checks()), moduleId, userId);
        return path(userId, pathOfModule(moduleId));
    }

    @Transactional
    public Map<String, Object> deleteModule(String userId, String moduleId) {
        Db.requireOwned(jdbc, "learning_modules", moduleId, userId, "Module");
        String pathId = pathOfModule(moduleId);
        Db.update(jdbc, "DELETE FROM learning_modules WHERE id = ? AND user_id = ?", moduleId, userId);
        recomputeLevel(userId, pathId);
        return path(userId, pathId);
    }

    @Transactional
    public Map<String, Object> addItem(String userId, String moduleId, ItemRequest r) {
        Db.requireOwned(jdbc, "learning_modules", moduleId, userId, "Module");
        int seq = (int) Db.count(jdbc, "SELECT coalesce(max(seq), -1) + 1 FROM learning_items WHERE module_id = ?", moduleId);
        Db.update(jdbc, """
                INSERT INTO learning_items (id, module_id, user_id, seq, kind, title, detail, resource_url, resource_name, est_minutes, status, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,'TODO',?)""", Ids.newId(), moduleId, userId, seq, r.kind(), r.title().trim(), Db.blankToNull(r.detail()),
                Db.blankToNull(r.resourceUrl()), Db.blankToNull(r.resourceName()), r.estMinutes(), clock.instant());
        refreshModuleStatus(moduleId);
        return path(userId, pathOfModule(moduleId));
    }

    @Transactional
    public Map<String, Object> updateItem(String userId, String itemId, ItemRequest r) {
        Db.requireOwned(jdbc, "learning_items", itemId, userId, "Item");
        Db.update(jdbc, "UPDATE learning_items SET kind=?, title=?, detail=?, resource_url=?, resource_name=?, est_minutes=? WHERE id=? AND user_id=?",
                r.kind(), r.title().trim(), Db.blankToNull(r.detail()), Db.blankToNull(r.resourceUrl()), Db.blankToNull(r.resourceName()),
                r.estMinutes(), itemId, userId);
        return path(userId, pathOfModule(moduleOfItem(itemId)));
    }

    @Transactional
    public Map<String, Object> setItemStatus(String userId, String itemId, ItemStatusRequest r) {
        Map<String, Object> item = Db.one(jdbc, "SELECT kind, module_id AS m FROM learning_items WHERE id = ? AND user_id = ?", itemId, userId)
                .orElseThrow(() -> ApiException.notFound("Item"));
        if ("PROJECT".equals(item.get("kind")) && "DONE".equals(r.status()) && (r.evidence() == null || r.evidence().isBlank())) {
            throw ApiException.validation("evidence", "a finished project needs evidence - a link, a demo or a short description of what you built");
        }
        Instant now = clock.instant();
        Db.update(jdbc, """
                UPDATE learning_items SET status = ?, evidence = coalesce(?, evidence),
                    completed_at = CASE WHEN ? = 'DONE' THEN coalesce(completed_at, ?) ELSE NULL END WHERE id = ? AND user_id = ?""",
                r.status(), Db.blankToNull(r.evidence()), r.status(), now, itemId, userId);
        String moduleId = (String) item.get("m");
        refreshModuleStatus(moduleId);
        if ("DONE".equals(r.status()) && "PROJECT".equals(item.get("kind"))) {
            xp.award(userId, XpService.Kind.PROJECT, itemId, 40, settings.today(userId));
        }
        return path(userId, pathOfModule(moduleId));
    }

    @Transactional
    public Map<String, Object> deleteItem(String userId, String itemId) {
        Db.requireOwned(jdbc, "learning_items", itemId, userId, "Item");
        String moduleId = moduleOfItem(itemId);
        Db.update(jdbc, "DELETE FROM learning_items WHERE id = ? AND user_id = ?", itemId, userId);
        refreshModuleStatus(moduleId);
        return path(userId, pathOfModule(moduleId));
    }

    /** TODO -> DOING -> DONE follows the items; MASTERED is only ever set by an assessment and is kept. */
    private void refreshModuleStatus(String moduleId) {
        Db.update(jdbc, """
                UPDATE learning_modules m SET status = CASE
                    WHEN m.status = 'MASTERED' THEN 'MASTERED'
                    WHEN NOT EXISTS (SELECT 1 FROM learning_items i WHERE i.module_id = m.id AND i.status IN ('TODO','DOING'))
                         AND EXISTS (SELECT 1 FROM learning_items i WHERE i.module_id = m.id) THEN 'DONE'
                    WHEN EXISTS (SELECT 1 FROM learning_items i WHERE i.module_id = m.id AND i.status IN ('DOING','DONE')) THEN 'DOING'
                    ELSE 'TODO' END
                WHERE m.id = ?""", moduleId);
        scheduleReviews(moduleId);
    }

    /** Expanding review intervals after a module is finished (spacing effect: Cepeda et al. 2006). */
    static final int[] REVIEW_DAYS = {1, 3, 7, 21, 60};

    private void scheduleReviews(String moduleId) {
        Map<String, Object> m = Db.one(jdbc, "SELECT user_id AS u, status FROM learning_modules WHERE id = ?", moduleId).orElse(null);
        if (m == null || !List.of("DONE", "MASTERED").contains(m.get("status"))
                || Db.count(jdbc, "SELECT count(*) FROM learning_reviews WHERE module_id = ?", moduleId) > 0) {
            return;
        }
        String userId = (String) m.get("u");
        LocalDate today = settings.today(userId);
        for (int i = 0; i < REVIEW_DAYS.length; i++) {
            Db.update(jdbc, """
                    INSERT INTO learning_reviews (id, module_id, user_id, round, due_date, created_at) VALUES (?,?,?,?,?,?)
                    ON CONFLICT (module_id, round) DO NOTHING""", Ids.newId(), moduleId, userId, i + 1, today.plusDays(REVIEW_DAYS[i]), clock.instant());
        }
    }

    /** Reviews due today or earlier, plus the next two weeks. */
    @Transactional(readOnly = true)
    public Map<String, Object> reviews(String userId) {
        LocalDate today = settings.today(userId);
        String sql = """
                SELECT r.id, r.round, r.due_date AS "dueDate", m.id AS "moduleId", m.title AS "moduleTitle", m.checks, p.id AS "pathId",
                       p.title AS "pathTitle"
                FROM learning_reviews r JOIN learning_modules m ON m.id = r.module_id JOIN learning_paths p ON p.id = m.path_id
                WHERE r.user_id = ? AND r.done_at IS NULL AND p.status <> 'ARCHIVED' AND r.due_date %s ORDER BY r.due_date, r.round""";
        List<Map<String, Object>> due = Db.list(jdbc, sql.formatted("<= ?"), userId, today);
        due.forEach(r -> r.put("checks", readList((String) r.get("checks"))));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("due", due);
        out.put("upcoming", Db.list(jdbc, sql.formatted("BETWEEN ? AND ?"), userId, today.plusDays(1), today.plusDays(14)).stream()
                .peek(r -> r.remove("checks")).toList());
        out.put("note", "Recalling something just as you start to forget it makes it stick. Answer the module's checks from memory, then rate how it went.");
        return out;
    }

    /** HARD pulls the next review closer (in 2 days); EASY and OK keep the schedule. */
    @Transactional
    public Map<String, Object> completeReview(String userId, String reviewId, String recall) {
        Map<String, Object> r = Db.one(jdbc, "SELECT module_id AS m, round FROM learning_reviews WHERE id = ? AND user_id = ? AND done_at IS NULL",
                reviewId, userId).orElseThrow(() -> ApiException.notFound("Review"));
        Db.update(jdbc, "UPDATE learning_reviews SET done_at = ?, recall = ? WHERE id = ?", clock.instant(), recall, reviewId);
        if ("HARD".equals(recall)) {
            Db.update(jdbc, """
                    UPDATE learning_reviews SET due_date = least(due_date, ?) WHERE module_id = ? AND done_at IS NULL
                      AND round = (SELECT min(round) FROM learning_reviews WHERE module_id = ? AND done_at IS NULL)""",
                    settings.today(userId).plusDays(2), r.get("m"), r.get("m"));
        }
        xp.award(userId, XpService.Kind.LEARNING, "review:" + reviewId, 3, settings.today(userId));
        return reviews(userId);
    }

    private String pathOfModule(String moduleId) {
        return jdbc.queryForObject("SELECT path_id FROM learning_modules WHERE id = ?", String.class, moduleId);
    }

    private String moduleOfItem(String itemId) {
        return jdbc.queryForObject("SELECT module_id FROM learning_items WHERE id = ?", String.class, itemId);
    }

    // ------------------------------------------------------------------ sessions

    @Transactional
    public Map<String, Object> addSession(String userId, String pathId, SessionRequest r) {
        Db.requireOwned(jdbc, "learning_paths", pathId, userId, "Learning path");
        if (r.itemId() != null && Db.count(jdbc, """
                SELECT count(*) FROM learning_items i JOIN learning_modules m ON m.id = i.module_id WHERE i.id = ? AND m.path_id = ?""",
                r.itemId(), pathId) == 0) {
            throw ApiException.notFound("Item");
        }
        Db.requireOwnedOrNull(jdbc, "focus_sessions", r.focusSessionId(), userId, "Focus session");
        LocalDate today = settings.today(userId);
        String id = Ids.newId();
        Db.update(jdbc, """
                INSERT INTO learning_sessions (id, user_id, path_id, item_id, focus_session_id, activity, target, minutes, what_learned,
                    struggled_with, difficulty, local_date, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                id, userId, pathId, r.itemId(), r.focusSessionId(), r.activity(), Db.blankToNull(r.target()), r.minutes(), Db.blankToNull(r.whatLearned()),
                Db.blankToNull(r.struggledWith()), r.difficulty(), today, clock.instant());
        if (r.itemId() != null) {
            Db.update(jdbc, "UPDATE learning_items SET status = 'DOING' WHERE id = ? AND status = 'TODO'", r.itemId());
            refreshModuleStatus(moduleOfItem(r.itemId()));
        }
        if (r.minutes() >= 10) {
            xp.award(userId, XpService.Kind.LEARNING, id, 5, today);
        }
        return path(userId, pathId);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> analytics(String userId, int days) {
        LocalDate today = settings.today(userId);
        LocalDate from = today.minusDays(days - 1L);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("byActivity", Db.list(jdbc, """
                SELECT activity, sum(minutes) AS minutes FROM learning_sessions WHERE user_id = ? AND local_date BETWEEN ? AND ?
                GROUP BY 1 ORDER BY 2 DESC""", userId, from, today));
        out.put("daily", Db.list(jdbc, """
                SELECT d::date AS date, coalesce(sum(s.minutes),0) AS minutes FROM generate_series(?::date, ?::date, interval '1 day') d
                LEFT JOIN learning_sessions s ON s.local_date = d::date AND s.user_id = ? GROUP BY d ORDER BY d""", from, today, userId));
        out.put("byPath", Db.list(jdbc, """
                SELECT p.title, coalesce(sum(s.minutes),0) AS minutes, p.weekly_minutes AS "weeklyTarget" FROM learning_paths p
                LEFT JOIN learning_sessions s ON s.path_id = p.id AND s.local_date BETWEEN ? AND ?
                WHERE p.user_id = ? AND p.status = 'ACTIVE' GROUP BY p.id, p.title, p.weekly_minutes""", from, today, userId));
        out.put("projectsDone", Db.count(jdbc, "SELECT count(*) FROM learning_items WHERE user_id = ? AND kind = 'PROJECT' AND status = 'DONE'", userId));
        out.put("modulesMastered", Db.count(jdbc, "SELECT count(*) FROM learning_modules WHERE user_id = ? AND status = 'MASTERED'", userId));
        return out;
    }

    // ------------------------------------------------------------------ assessment

    /** Pure scoring: rubric 0..2 per check -> percentage. */
    public static int rubricScore(List<Integer> rubric) {
        if (rubric == null || rubric.isEmpty()) {
            throw ApiException.validation("rubric", "answer every check");
        }
        int sum = rubric.stream().mapToInt(Integer::intValue).sum();
        return (int) Math.round(sum * 100.0 / (rubric.size() * 2));
    }

    /** Pure mastery rule. */
    public static boolean mastered(int score, int projectsTotal, int projectsDoneWithEvidence) {
        return score >= MASTERY_SCORE && projectsDoneWithEvidence >= projectsTotal;
    }

    /** Pure level rule: highest level L such that every module with level <= L is mastered (and at least one exists). */
    public static int pathLevel(List<int[]> modules) {
        int level = 0;
        for (int l = 1; l <= 4; l++) {
            final int lv = l;
            List<int[]> upTo = modules.stream().filter(m -> m[0] <= lv).toList();
            boolean any = modules.stream().anyMatch(m -> m[0] == lv);
            if (!any) {
                if (upTo.isEmpty()) {
                    continue;
                }
                break;
            }
            if (upTo.stream().allMatch(m -> m[1] == 1)) {
                level = l;
            } else {
                break;
            }
        }
        return level;
    }

    @Transactional
    public Map<String, Object> assess(String userId, String moduleId, AssessmentRequest r) {
        Map<String, Object> m = Db.one(jdbc, "SELECT path_id AS p, checks FROM learning_modules WHERE id = ? AND user_id = ?", moduleId, userId)
                .orElseThrow(() -> ApiException.notFound("Module"));
        String pathId = (String) m.get("p");
        long projects = Db.count(jdbc, "SELECT count(*) FROM learning_items WHERE module_id = ? AND kind = 'PROJECT' AND status <> 'SKIPPED'", moduleId);
        long projectsDone = Db.count(jdbc, """
                SELECT count(*) FROM learning_items WHERE module_id = ? AND kind = 'PROJECT' AND status = 'DONE' AND evidence IS NOT NULL""", moduleId);
        int score = switch (r.kind()) {
            case "SELF_RUBRIC" -> {
                List<String> checks = readList((String) m.get("checks"));
                if (checks.isEmpty() || r.rubric() == null || r.rubric().size() != checks.size()) {
                    throw ApiException.validation("rubric", "answer each of the module's " + checks.size() + " checks");
                }
                yield rubricScore(r.rubric());
            }
            case "PROJECT_REVIEW" -> {
                if (projects == 0 || projectsDone < projects) {
                    throw ApiException.validation("kind", "finish the module's project (with evidence) before a project review");
                }
                if (r.score() == null) {
                    throw ApiException.validation("score", "is required");
                }
                yield r.score();
            }
            default -> {
                if (r.correct() == null || r.total() == null || r.correct() > r.total()) {
                    throw ApiException.validation("correct", "give how many of the questions you answered correctly");
                }
                yield (int) Math.round(r.correct() * 100.0 / r.total());
            }
        };
        Instant now = clock.instant();
        Db.update(jdbc, "INSERT INTO assessments (id, user_id, path_id, module_id, kind, score, answers, notes, taken_at) VALUES (?,?,?,?,?,?,?::jsonb,?,?)",
                Ids.newId(), userId, pathId, moduleId, r.kind(), score, r.rubric() == null ? null : write(r.rubric()), Db.blankToNull(r.notes()), now);
        boolean mastered = mastered(score, (int) projects, (int) projectsDone);
        if (mastered) {
            Db.update(jdbc, "UPDATE learning_modules SET status = 'MASTERED' WHERE id = ?", moduleId);
            scheduleReviews(moduleId);
        }
        recomputeLevel(userId, pathId);
        xp.award(userId, XpService.Kind.ASSESSMENT, moduleId + ":" + now.getEpochSecond(), 15, settings.today(userId));
        Map<String, Object> out = path(userId, pathId);
        out.put("result", Map.of("score", score, "mastered", mastered,
                "message", mastered ? "Module mastered - you showed you can do this."
                        : score >= MASTERY_SCORE ? "Strong score. Finish the module's project with evidence to mark it mastered."
                        : "Good honest check. Practise the weaker points and try again - that's how mastery is built."));
        return out;
    }

    private void recomputeLevel(String userId, String pathId) {
        List<int[]> modules = new ArrayList<>();
        Db.list(jdbc, "SELECT level, status FROM learning_modules WHERE path_id = ?", pathId)
                .forEach(x -> modules.add(new int[]{Db.intVal(x.get("level")), "MASTERED".equals(x.get("status")) ? 1 : 0}));
        int assessed = pathLevel(modules);
        // never lower a level the user started with; only assessments raise it
        Db.update(jdbc, "UPDATE learning_paths SET current_level = greatest(current_level, ?), updated_at = ? WHERE id = ? AND user_id = ?",
                assessed, clock.instant(), pathId, userId);
    }

    /**
     * Practice questions for a module. With an AI provider (and entitlement) the model writes fresh questions, which are
     * validated; otherwise (or if the output is unusable) the module's own checks are returned as recall prompts.
     */
    @Transactional(readOnly = true)
    public Map<String, Object> quiz(String userId, String moduleId) {
        Map<String, Object> m = Db.one(jdbc, """
                SELECT m.title, m.summary, m.checks, p.title AS "pathTitle" FROM learning_modules m JOIN learning_paths p ON p.id = m.path_id
                WHERE m.id = ? AND m.user_id = ?""", moduleId, userId).orElseThrow(() -> ApiException.notFound("Module"));
        List<String> checks = readList((String) m.get("checks"));
        Map<String, Object> out = new LinkedHashMap<>();
        if (billing.has(userId, Entitlements.Feature.AI_QUIZ) && settings.entity(userId).isAiEnabled() && ai.available()) {
            String prompt = "Write 5 short practice questions (with concise model answers) that test practical understanding of the module \""
                    + m.get("title") + "\" in the learning path \"" + m.get("pathTitle") + "\". Module summary: " + m.get("summary")
                    + ". Reply with JSON only: {\"questions\":[{\"question\":\"...\",\"answer\":\"...\"}]}";
            Optional<String> reply = ai.chat("You are a precise tutor. Output valid JSON only, no commentary.", List.of(), prompt, 0.3);
            List<Map<String, String>> questions = reply.map(AcademyService::parseQuiz).orElse(List.of());
            if (!questions.isEmpty()) {
                out.put("source", "AI");
                out.put("questions", questions);
                out.put("note", "Generated by an AI model - answers can contain mistakes. Check against official documentation.");
                return out;
            }
        }
        out.put("source", "RUBRIC");
        out.put("questions", checks.stream().map(c -> Map.of("question", c, "answer", "")).toList());
        out.put("note", "Answer each from memory first (active recall), then check your notes or the linked resource.");
        return out;
    }

    /** Validates model output; anything malformed yields an empty list (the caller falls back). */
    public static List<Map<String, String>> parseQuiz(String raw) {
        try {
            String json = raw.substring(raw.indexOf('{'), raw.lastIndexOf('}') + 1);
            JsonNode n = new ObjectMapper().readTree(json).path("questions");
            List<Map<String, String>> out = new ArrayList<>();
            if (!n.isArray()) {
                return List.of();
            }
            for (JsonNode q : n) {
                String question = q.path("question").asText("").trim();
                String answer = q.path("answer").asText("").trim();
                if (question.length() >= 8 && question.length() <= 400 && answer.length() <= 1500) {
                    out.add(Map.of("question", question, "answer", answer));
                }
            }
            return out.size() >= 2 ? out.subList(0, Math.min(out.size(), 8)) : List.of();
        } catch (RuntimeException | JsonProcessingException e) {
            return List.of();
        }
    }

    private String write(Object o) {
        try {
            return mapper.writeValueAsString(o);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private List<String> readList(String json) {
        if (json == null) {
            return List.of();
        }
        try {
            return List.of(mapper.readValue(json, String[].class));
        } catch (JsonProcessingException e) {
            return List.of();
        }
    }
}
