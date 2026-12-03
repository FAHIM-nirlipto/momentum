package com.momentum.config;

import com.momentum.academy.AcademyDtos.PathRequest;
import com.momentum.academy.AcademyService;
import com.momentum.billing.BillingService;
import com.momentum.common.Db;
import com.momentum.common.Ids;
import com.momentum.growth.XpService;
import com.momentum.identity.service.UserProvisioningService;
import com.momentum.user.domain.Role;
import com.momentum.user.domain.User;
import com.momentum.user.repository.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

/**
 * DEV ONLY (app.seed.enabled, on in the dev profile). Creates three local demo accounts:
 * <ul>
 *   <li>{@code demo} - onboarded learner with three weeks of clearly-demo sample history (so every screen has data);</li>
 *   <li>{@code newbie} - fresh account that starts in onboarding;</li>
 *   <li>{@code admin} - administrator.</li>
 * </ul>
 * Password for all: {@value #DEMO_PASSWORD}. Never enabled in production.
 */
@Slf4j
@Component
@Order(20)
@ConditionalOnProperty(prefix = "app.seed", name = "enabled", havingValue = "true")
public class DevDataSeeder implements ApplicationRunner {

    public static final String DEMO_PASSWORD = "Momentum2026";

    private final UserRepository users;
    private final UserProvisioningService provisioning;
    private final AcademyService academy;
    private final BillingService billing;
    private final XpService xp;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final Clock clock;

    public DevDataSeeder(UserRepository users, UserProvisioningService provisioning, AcademyService academy, BillingService billing,
                         XpService xp, JdbcTemplate jdbc, TransactionTemplate tx, Clock clock) {
        this.users = users;
        this.provisioning = provisioning;
        this.academy = academy;
        this.billing = billing;
        this.xp = xp;
        this.jdbc = jdbc;
        this.tx = tx;
        this.clock = clock;
    }

    @Override
    public void run(ApplicationArguments args) {
        String zone = ZoneId.systemDefault().getId();
        create("newbie", "New Member", zone, Set.of(), false);
        create("admin", "Platform Admin", zone, Set.of(Role.ADMIN), true);
        if (!users.existsByUsername("demo")) {
            String id = create("demo", "Demo Learner", zone, Set.of(), true);
            tx.executeWithoutResult(s -> seedHistory(id, ZoneId.of(zone)));
            billing.setPlan(null, id, "PREMIUM");
            tx.executeWithoutResult(s -> xp.checkAchievements(id)); // history was inserted directly, so evaluate it once
            log.info("Dev seed: demo history created for 'demo'");
        }
    }

    private String create(String username, String name, String zone, Set<Role> roles, boolean onboarded) {
        if (users.existsByUsername(username)) {
            return users.findByUsername(username).map(User::getId).orElseThrow();
        }
        String id = tx.execute(s -> {
            User u = provisioning.create(username + "@momentum.local", username, name, DEMO_PASSWORD, zone, roles);
            u.setEmailVerified(true);
            u.setOnboarded(onboarded);
            return u.getId();
        });
        log.info("Dev seed: created account '{}' (password {})", username, DEMO_PASSWORD);
        return id;
    }

    private void seedHistory(String uid, ZoneId zone) {
        Random rnd = new Random(42);
        Instant now = clock.instant();
        LocalDate today = now.atZone(zone).toLocalDate();

        String vision = goal(uid, null, "VISION", "Become a highly skilled software engineer", "CAREER", null, now);
        String longTerm = goal(uid, vision, "LONG_TERM", "Become a professional Java backend developer", "CAREER", today.plusMonths(10), now);
        String quarter = goal(uid, longTerm, "QUARTERLY", "Master Spring Boot and build two real projects", "LEARNING", today.plusDays(70), now);
        String month = goal(uid, quarter, "MONTHLY", "Learn Spring Security and database integration", "LEARNING", today.plusDays(20), now);
        goal(uid, null, "YEARLY", "Run a 10 km race", "HEALTH", today.plusMonths(6), now);
        String m1 = milestone(uid, month, "Understand the security filter chain", now.minusSeconds(86400 * 5), now);
        milestone(uid, month, "Complete the authentication module", null, now);
        milestone(uid, month, "Persist users with JPA + Flyway", null, now);
        Db.update(jdbc, "UPDATE goal_milestones SET due_date = ? WHERE id = ?", today.minusDays(4), m1);

        String t1 = task(uid, month, "Implement JWT token generation", "IN_PROGRESS", today, 90, now);
        task(uid, month, "Study JWT architecture", "DONE", today.minusDays(1), 45, now);
        task(uid, month, "Write integration tests for login", "TODO", today.plusDays(1), 60, now);
        task(uid, null, "Book dentist appointment", "TODO", today, 10, now);
        Db.update(jdbc, """
                INSERT INTO daily_plans (id, user_id, plan_date, main_outcome, priority1_task_id, planned_focus_minutes, committed_at, source, created_at, updated_at)
                VALUES (?,?,?,?,?,?,?,'USER',?,?)""", Ids.newId(), uid, today, "Working JWT login endpoint", t1, 120, now, now, now);

        String read = habit(uid, "BUILD", "Read 10 pages", "After I finish breakfast", "Read one page", 20, today.minusDays(21), now);
        String code = habit(uid, "BUILD", "Practise coding", "After I come home", "Open the IDE and write one test", 30, today.minusDays(21), now);
        String sleep = habit(uid, "BUILD", "Lights out by 23:30", "When my 23:00 alarm rings", "Phone on the charger outside the bedroom", null, today.minusDays(14), now);
        String yt = habit(uid, "REDUCE", "Late-night YouTube", null, null, null, today.minusDays(14), now);
        for (int d = 21; d >= 1; d--) {
            LocalDate day = today.minusDays(d);
            habitLog(uid, read, day, rnd.nextInt(10) < 7 ? "DONE" : rnd.nextBoolean() ? "PARTIAL" : "MISSED", now);
            habitLog(uid, code, day, rnd.nextInt(10) < 6 ? "DONE" : rnd.nextInt(3) == 0 ? "SKIPPED" : "MISSED", now);
            if (d <= 14) {
                habitLog(uid, sleep, day, rnd.nextInt(10) < 5 ? "DONE" : "MISSED", now);
                habitLog(uid, yt, day, rnd.nextInt(10) < 6 ? "DONE" : "SLIP", now);
            }
        }
        String plan = Ids.newId();
        Db.update(jdbc, """
                INSERT INTO behavior_plans (id, user_id, habit_id, behavior, when_it_happens, reward_obtained, underlying_need, friction_up,
                    friction_down, target, daily_limit_minutes, baseline_minutes, severity, step, status, created_at, updated_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,2,7,'ACTIVE',?,?)""", plan, uid, yt, "Watching YouTube for hours late at night",
                "In bed after 22:30, when I'm tired after work", "Switching off, light entertainment", "FATIGUE",
                "Log out of YouTube on the phone; charge the phone outside the bedroom", "Keep a book and an audiobook next to the bed",
                "Under 30 minutes a night, nothing after 23:00", 30, 150, now, now);
        String trig = Ids.newId();
        Db.update(jdbc, "INSERT INTO behavior_triggers (id, plan_id, user_id, kind, description, created_at) VALUES (?,?,?,'TIME',?,?)", trig, plan, uid, "In bed after 22:30", now);
        String repl = Ids.newId();
        Db.update(jdbc, "INSERT INTO replacement_behaviors (id, plan_id, user_id, description, tried_count, helped_count, created_at) VALUES (?,?,?,?,6,4,?)",
                repl, plan, uid, "Listen to 15 minutes of an audiobook", now);
        for (int d = 12; d >= 1; d -= 2) {
            Instant at = today.minusDays(d).atTime(22, 45).atZone(zone).toInstant();
            boolean resisted = d % 4 == 0;
            Db.update(jdbc, """
                    INSERT INTO behavior_events (id, plan_id, user_id, trigger_id, replacement_id, resisted, minutes, feeling, occurred_at, local_date, local_minute)
                    VALUES (?,?,?,?,?,?,?,'FATIGUE',?,?,?)""", Ids.newId(), plan, uid, trig, resisted ? repl : null, resisted, resisted ? 0 : 40 + rnd.nextInt(60),
                    at, today.minusDays(d), 22 * 60 + 45);
        }

        String[] cats = {"SOCIAL_MEDIA", "MESSAGING", "THOUGHT", "VIDEO", "NOTIFICATION", "FATIGUE"};
        for (int d = 14; d >= 1; d--) {
            LocalDate day = today.minusDays(d);
            if (rnd.nextInt(7) == 0) {
                continue;
            }
            int sessions = 1 + rnd.nextInt(3);
            int startMin = 9 * 60 + rnd.nextInt(60);
            for (int i = 0; i < sessions; i++) {
                int len = List.of(25, 25, 45, 50, 15).get(rnd.nextInt(5));
                Instant start = day.atStartOfDay(zone).toInstant().plusSeconds(startMin * 60L);
                Instant end = start.plusSeconds(len * 60L);
                String fid = Ids.newId();
                boolean done = rnd.nextInt(8) != 0;
                Db.update(jdbc, """
                        INSERT INTO focus_sessions (id, user_id, task_id, goal_id, intention, mode, planned_seconds, status, started_at, ended_at,
                            focused_seconds, local_date, start_minute, outcome, quality, created_at, updated_at)
                        VALUES (?,?,?,?,?,'TIMER',?,?,?,?,?,?,?,?,?,?,?)""", fid, uid, i == 0 ? t1 : null, month,
                        i == 0 ? "Get the token service compiling" : "Read the Spring Security reference", len * 60, done ? "COMPLETED" : "ABANDONED",
                        start, end, done ? len * 60 : len * 30, day, startMin, done ? (rnd.nextBoolean() ? "YES" : "PARTLY") : null,
                        done ? 3 + rnd.nextInt(3) : null, start, end);
                Db.update(jdbc, """
                        INSERT INTO time_entries (id, user_id, category_id, focus_session_id, description, started_at, ended_at, source, created_at, updated_at)
                        VALUES (?,?,'00000000-0000-0000-0000-00000000c001',?,?,?,?,'FOCUS',?,?)""", Ids.newId(), uid, fid, "Focus session", start,
                        done ? end : start.plusSeconds(len * 30L), end, end);
                for (int k = rnd.nextInt(3); k > 0; k--) {
                    String c = cats[rnd.nextInt(cats.length)];
                    Db.update(jdbc, """
                            INSERT INTO distraction_events (id, user_id, session_id, category, trigger_source, acted_on, minutes_lost, occurred_at, local_date, local_minute)
                            VALUES (?,?,?,?,?,?,?,?,?,?)""", Ids.newId(), uid, fid, c, List.of("THOUGHT", "FATIGUE").contains(c) ? "INTERNAL" : "EXTERNAL",
                            rnd.nextBoolean(), rnd.nextInt(6), start.plusSeconds(600), day, startMin + 10);
                }
                startMin += len + 15 + rnd.nextInt(90);
            }
            // a few non-focus entries so the time report has a shape
            Instant eve = day.atTime(20, 0).atZone(zone).toInstant();
            Db.update(jdbc, """
                    INSERT INTO time_entries (id, user_id, category_id, description, started_at, ended_at, source, created_at, updated_at)
                    VALUES (?,?,'00000000-0000-0000-0000-00000000c006','Dinner with family',?,?,'MANUAL',?,?)""", Ids.newId(), uid, eve, eve.plusSeconds(3600), eve, eve);
            Db.update(jdbc, """
                    INSERT INTO time_entries (id, user_id, category_id, description, started_at, ended_at, source, created_at, updated_at)
                    VALUES (?,?,'00000000-0000-0000-0000-00000000c009','Series',?,?,'MANUAL',?,?)""", Ids.newId(), uid, eve.plusSeconds(9000),
                    eve.plusSeconds(9000 + 2400 + rnd.nextInt(3600)), eve, eve);
        }

        if (Db.count(jdbc, "SELECT count(*) FROM skill_tracks WHERE code = 'java-backend'") > 0) {
            Map<String, Object> path = academy.createPath(uid, new PathRequest("java-backend", longTerm, "Java Backend Development",
                    "To get my first backend developer job", 1, 3, 420));
            String pathId = (String) path.get("id");
            List<Map<String, Object>> items = Db.list(jdbc, """
                    SELECT i.id, i.kind FROM learning_items i JOIN learning_modules m ON m.id = i.module_id
                    WHERE m.path_id = ? AND m.status <> 'DONE' ORDER BY m.seq, i.seq LIMIT 3""", pathId);
            for (int i = 0; i < items.size(); i++) {
                Db.update(jdbc, "UPDATE learning_items SET status = ?, completed_at = ? WHERE id = ?", i < 2 ? "DONE" : "DOING",
                        i < 2 ? now : null, items.get(i).get("id"));
            }
            String[] acts = {"PRACTICE", "READING", "VIDEO", "ACTIVE_RECALL", "PROJECT"};
            for (int d = 13; d >= 1; d -= 2) {
                Db.update(jdbc, """
                        INSERT INTO learning_sessions (id, user_id, path_id, activity, minutes, what_learned, local_date, created_at)
                        VALUES (?,?,?,?,?,?,?,?)""", Ids.newId(), uid, pathId, acts[rnd.nextInt(acts.length)], 30 + rnd.nextInt(60),
                        "Demo session", today.minusDays(d), now);
            }
            Db.update(jdbc, "UPDATE learning_modules SET status = 'DOING' WHERE path_id = ? AND status = 'TODO' AND seq = (SELECT min(seq) FROM learning_modules WHERE path_id = ? AND status = 'TODO')",
                    pathId, pathId);
        }
        for (int d = 6; d >= 1; d--) {
            Db.update(jdbc, """
                    INSERT INTO journal_entries (id, user_id, entry_date, kind, accomplished, learned, lost_time, improve, grateful, mood, energy, created_at, updated_at)
                    VALUES (?,?,?,'DAILY_REVIEW',?,?,?,?,?,?,?,?,?)""", Ids.newId(), uid, today.minusDays(d), "Two focus sessions on the auth module",
                    "How the security filter chain is ordered", "Phone during the second session", "Start the first session before checking messages",
                    "A quiet morning", 3 + rnd.nextInt(3), 2 + rnd.nextInt(4), now, now);
        }
        Db.update(jdbc, """
                INSERT INTO distraction_items (id, user_id, kind, pattern, label, rule, allow_in_breaks, enabled, created_at) VALUES
                (?,?,'WEBSITE','youtube.com','YouTube','FOCUS_BLOCK',TRUE,TRUE,?), (?,?,'WEBSITE','facebook.com','Facebook','FOCUS_BLOCK',TRUE,TRUE,?),
                (?,?,'APP','Instagram (phone)','Instagram','WARN',TRUE,TRUE,?)""", Ids.newId(), uid, now, Ids.newId(), uid, now, Ids.newId(), uid, now);
        Db.update(jdbc, """
                INSERT INTO focus_schedules (id, user_id, label, days_mask, start_minute, end_minute, strict, enabled, created_at)
                VALUES (?,?,'Morning deep work',31,540,720,FALSE,TRUE,?)""", Ids.newId(), uid, now);
        Db.update(jdbc, """
                INSERT INTO xp_events (id, user_id, kind, ref_id, xp, local_date, created_at)
                SELECT gen_random_uuid()::varchar, user_id, 'FOCUS', id, least(30, 5 + focused_seconds / 300), local_date, created_at
                FROM focus_sessions WHERE user_id = ? AND status = 'COMPLETED' AND focused_seconds >= 300""", uid);
        Db.update(jdbc, """
                INSERT INTO xp_events (id, user_id, kind, ref_id, xp, local_date, created_at)
                SELECT gen_random_uuid()::varchar, user_id, 'HABIT', habit_id || ':' || log_date, CASE WHEN status = 'DONE' THEN 5 ELSE 3 END, log_date, created_at
                FROM habit_logs WHERE user_id = ? AND status IN ('DONE','PARTIAL')""", uid);
        Db.update(jdbc, "UPDATE user_settings SET extension_usage_tracking = FALSE WHERE user_id = ?", uid);
        seedEvidenceFeatures(uid, today, zone, now);
    }

    /** Demo data for the V7 features so every screen shows real values (estimates, reviews, park notes ...). */
    private void seedEvidenceFeatures(String uid, LocalDate today, ZoneId zone, Instant now) {
        String month = jdbc.queryForObject("SELECT id FROM goals WHERE user_id = ? AND level = 'MONTHLY'", String.class, uid);
        Db.update(jdbc, """
                UPDATE goals SET obstacle = 'Evenings get eaten by series', if_then_plan = 'If I feel tired after work, I do one 25-minute session before dinner',
                    motivation_type = 'OWN', success_criteria = 'Login with JWT works end to end, with tests' WHERE id = ?""", month);
        Db.update(jdbc, """
                UPDATE habits SET location = 'Kitchen table', pair_with = 'My first cup of tea', obstacle = 'Phone at the table',
                    identity_statement = 'I am someone who reads every day' WHERE user_id = ? AND title = 'Read 10 pages'""", uid);
        Db.update(jdbc, """
                UPDATE habits SET identity_statement = 'I am becoming a developer who practises daily', location = 'Desk in my room'
                WHERE user_id = ? AND title = 'Practise coding'""", uid);
        Db.update(jdbc, """
                UPDATE habit_logs SET miss_reason = 'NO_PROMPT' WHERE status = 'MISSED' AND habit_id IN
                    (SELECT id FROM habits WHERE user_id = ? AND title = 'Lights out by 23:30')""", uid);
        Db.update(jdbc, """
                UPDATE behavior_plans SET hide_cue = 'Charge the phone in the kitchen, not by the bed',
                    reframe = 'Sleep is what makes tomorrow''s focus possible', consequence = 'Tell my brother when I watch past midnight'
                WHERE user_id = ?""", uid);
        String plan = jdbc.queryForObject("SELECT id FROM behavior_plans WHERE user_id = ? LIMIT 1", String.class, uid);
        Db.update(jdbc, "INSERT INTO behavior_actions (id, plan_id, user_id, description, done_at, created_at) VALUES (?,?,?,?,?,?), (?,?,?,?,?,?)",
                Ids.newId(), plan, uid, "Log out of YouTube on the phone", now, now, Ids.newId(), plan, uid, "Turn off YouTube notifications", null, now);
        // finished tasks with an estimate and real focus time -> personal estimate multiplier (~1.3)
        int[][] est = {{30, 40}, {45, 60}, {60, 75}, {25, 35}};
        for (int i = 0; i < est.length; i++) {
            String t = Ids.newId();
            LocalDate day = today.minusDays(10 - i * 2L);
            Instant start = day.atTime(15, 0).atZone(zone).toInstant();
            Db.update(jdbc, """
                    INSERT INTO tasks (id, user_id, goal_id, title, status, priority, estimate_minutes, completed_at, created_at, updated_at)
                    VALUES (?,?,?,?,'DONE',2,?,?,?,?)""", t, uid, month, "Practice exercise " + (i + 1), est[i][0], start.plusSeconds(est[i][1] * 60L), now, now);
            Db.update(jdbc, """
                    INSERT INTO focus_sessions (id, user_id, task_id, goal_id, intention, mode, planned_seconds, status, started_at, ended_at, focused_seconds,
                        local_date, start_minute, outcome, quality, depth, ritual_done, created_at, updated_at)
                    VALUES (?,?,?,?,?,'TIMER',?,'COMPLETED',?,?,?,?,900,'YES',4,'DEEP',TRUE,?,?)""", Ids.newId(), uid, t, month,
                    "Finish practice exercise " + (i + 1), est[i][1] * 60, start, start.plusSeconds(est[i][1] * 60L), est[i][1] * 60, day, start, start);
        }
        Db.update(jdbc, "UPDATE focus_sessions SET depth = 'SHALLOW' WHERE user_id = ? AND intention LIKE 'Read the Spring%'", uid);
        Db.update(jdbc, """
                UPDATE focus_sessions SET park_note = 'Token service compiles; next: write the refresh-token rotation test'
                WHERE id = (SELECT id FROM focus_sessions WHERE user_id = ? AND task_id IS NOT NULL AND status = 'COMPLETED' AND intention LIKE 'Get the token%'
                            ORDER BY ended_at DESC LIMIT 1)""", uid);
        Db.update(jdbc, "UPDATE journal_entries SET highlight_done = CASE WHEN extract(day FROM entry_date)::int % 3 = 0 THEN 'PARTLY' ELSE 'YES' END WHERE user_id = ?", uid);
        // the first module of the path was finished a day ago -> a spaced review is due today
        Db.list(jdbc, """
                SELECT m.id FROM learning_modules m JOIN learning_paths p ON p.id = m.path_id WHERE p.user_id = ? AND m.status = 'DONE'
                ORDER BY m.seq LIMIT 1""", uid).forEach(m -> {
            int[] days = {0, 2, 6, 20, 59};
            for (int i = 0; i < days.length; i++) {
                Db.update(jdbc, "INSERT INTO learning_reviews (id, module_id, user_id, round, due_date, created_at) VALUES (?,?,?,?,?,?)",
                        Ids.newId(), m.get("id"), uid, i + 1, today.plusDays(days[i]), now);
            }
        });
    }

    private String goal(String uid, String parent, String level, String title, String category, LocalDate target, Instant now) {
        String id = Ids.newId();
        Db.update(jdbc, """
                INSERT INTO goals (id, user_id, parent_id, level, title, category, status, priority, difficulty, start_date, target_date, created_at, updated_at)
                VALUES (?,?,?,?,?,?,'ACTIVE',1,3,?,?,?,?)""", id, uid, parent, level, title, category,
                now.atZone(ZoneId.systemDefault()).toLocalDate().minusDays(30), target, now, now);
        return id;
    }

    private String milestone(String uid, String goal, String title, Instant doneAt, Instant now) {
        String id = Ids.newId();
        Db.update(jdbc, "INSERT INTO goal_milestones (id, goal_id, user_id, title, done_at, sort_order, created_at) VALUES (?,?,?,?,?,(SELECT count(*) FROM goal_milestones WHERE goal_id = ?),?)",
                id, goal, uid, title, doneAt, goal, now);
        return id;
    }

    private String task(String uid, String goal, String title, String status, LocalDate scheduled, int estimate, Instant now) {
        String id = Ids.newId();
        Db.update(jdbc, """
                INSERT INTO tasks (id, user_id, goal_id, title, status, priority, estimate_minutes, scheduled_date, completed_at, created_at, updated_at)
                VALUES (?,?,?,?,?,1,?,?,?,?,?)""", id, uid, goal, title, status, estimate, scheduled, "DONE".equals(status) ? now.minusSeconds(86400) : null, now, now);
        return id;
    }

    private String habit(String uid, String kind, String title, String cue, String minimum, Integer target, LocalDate start, Instant now) {
        String id = Ids.newId();
        Db.update(jdbc, """
                INSERT INTO habits (id, user_id, kind, title, cue, minimum_action, target_minutes, recovery_plan, difficulty, schedule, days_mask,
                    status, start_date, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,2,'DAILY',127,'ACTIVE',?,?,?)""",
                id, uid, kind, title, cue, minimum, target, "If I miss a day, I do the smallest version the next day.", start, now, now);
        return id;
    }

    private void habitLog(String uid, String habit, LocalDate day, String status, Instant now) {
        Db.update(jdbc, "INSERT INTO habit_logs (id, habit_id, user_id, log_date, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?)",
                Ids.newId(), habit, uid, day, status, now, now);
    }
}
