package com.momentum.coach;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.momentum.billing.BillingService;
import com.momentum.billing.Entitlements;
import com.momentum.coach.CoachDtos.ChatRequest;
import com.momentum.coach.CoachDtos.ExperimentRequest;
import com.momentum.common.Db;
import com.momentum.common.Ids;
import com.momentum.common.error.ApiException;
import com.momentum.user.domain.UserSettings;
import com.momentum.user.service.SettingsService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Personal growth coach. Recommendations always come from the deterministic {@link RulesCoach}; chat uses a language
 * model only when one is configured, the user allows AI and the plan includes it - otherwise (or on any failure) the
 * rules coach answers. The model only receives aggregate facts, never journal text or private notes.
 */
@Slf4j
@Service
public class CoachService {

    static final String SYSTEM_PROMPT = """
            You are the MOMENTUM growth coach. You help one person improve focus, habits, time use, goals and skills.
            Rules you must follow:
            - Never shame, guilt or lecture. Be warm, specific and practical. Keep answers under 250 words.
            - Only use facts from the FACTS block. Never invent activity, numbers or history. If something is unknown, say so.
            - Separate what the records show ("Observation:") from what you suggest ("Suggestion:") and say briefly why.
            - Suggest small, realistic steps. Never propose schedules with more than 6 hours of deep work a day or no rest.
            - You are not a doctor or therapist. Do not diagnose. If the person describes severe distress, loss of control or
              thoughts of self-harm, encourage them kindly to contact a professional or local emergency/crisis service.
            - Do not invent book quotes, studies, links or courses.
            - The person decides; offer options, don't command.
            """;

    private final JdbcTemplate jdbc;
    private final CoachFacts facts;
    private final AiGateway ai;
    private final BillingService billing;
    private final SettingsService settings;
    private final ObjectMapper mapper;
    private final Clock clock;

    public CoachService(JdbcTemplate jdbc, CoachFacts facts, AiGateway ai, BillingService billing, SettingsService settings,
                        ObjectMapper mapper, Clock clock) {
        this.jdbc = jdbc;
        this.facts = facts;
        this.ai = ai;
        this.billing = billing;
        this.settings = settings;
        this.mapper = mapper;
        this.clock = clock;
    }

    public Map<String, Object> status(String userId) {
        Map<String, Object> s = new LinkedHashMap<>(ai.status());
        UserSettings us = settings.entity(userId);
        s.put("userEnabled", us.isAiEnabled());
        s.put("entitled", billing.has(userId, Entitlements.Feature.AI_COACH_LLM));
        s.put("mode", llmAllowed(userId) && ai.available() ? "AI" : "RULES");
        s.put("historyEnabled", us.isAiHistoryEnabled());
        return s;
    }

    private boolean llmAllowed(String userId) {
        return ai.configured() && settings.entity(userId).isAiEnabled() && billing.has(userId, Entitlements.Feature.AI_COACH_LLM);
    }

    // ------------------------------------------------------------------ recommendations

    /** Re-evaluates the rules and stores new recommendations (each dedupe key at most once - no nagging). */
    @Transactional
    public List<Map<String, Object>> refresh(String userId) {
        for (RulesCoach.Rec r : RulesCoach.recommendations(facts.collect(userId))) {
            Db.update(jdbc, """
                    INSERT INTO ai_recommendations (id, user_id, kind, title, body, observation, reason, action_link, source, status, dedupe_key, created_at)
                    VALUES (?,?,?,?,?,?,?,?,'RULES','PENDING',?,?) ON CONFLICT (user_id, dedupe_key) DO NOTHING""",
                    Ids.newId(), userId, r.kind(), cut(r.title(), 160), cut(r.body(), 1000), cut(r.observation(), 500), cut(r.reason(), 500),
                    r.link(), cut(r.dedupeKey(), 120), clock.instant());
        }
        return recommendations(userId, false);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> recommendations(String userId, boolean all) {
        return Db.list(jdbc, """
                SELECT id, kind, title, body, observation, reason, action_link AS "actionLink", source, status, created_at AS "createdAt",
                       decided_at AS "decidedAt" FROM ai_recommendations WHERE user_id = ?""" + (all ? "" : " AND status IN ('PENDING','ACCEPTED')")
                + " ORDER BY (status = 'PENDING') DESC, created_at DESC LIMIT 50", userId);
    }

    @Transactional
    public Map<String, Object> decide(String userId, String id, String status) {
        Db.requireOwned(jdbc, "ai_recommendations", id, userId, "Recommendation");
        Db.update(jdbc, "UPDATE ai_recommendations SET status = ?, decided_at = ? WHERE id = ? AND user_id = ?", status, clock.instant(), id, userId);
        return Db.one(jdbc, "SELECT id, status FROM ai_recommendations WHERE id = ?", id).orElseThrow();
    }

    // ------------------------------------------------------------------ chat

    @Transactional
    public Map<String, Object> chat(String userId, ChatRequest r) {
        UserSettings us = settings.entity(userId);
        boolean keep = us.isAiHistoryEnabled();
        String conversationId = r.conversationId();
        List<Map<String, String>> history = new ArrayList<>();
        if (conversationId != null) {
            Db.requireOwned(jdbc, "ai_conversations", conversationId, userId, "Conversation");
            Db.list(jdbc, """
                    SELECT role, content FROM (SELECT role, content, created_at FROM ai_messages WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 8) x
                    ORDER BY created_at""", conversationId)
                    .forEach(m -> history.add(Map.of("role", "USER".equals(m.get("role")) ? "user" : "assistant", "content", (String) m.get("content"))));
        }
        Map<String, Object> f = facts.collect(userId);
        RulesCoach.Reply rules = RulesCoach.reply(r.message(), f);
        String text = rules.text();
        String mode = "RULES";
        if (!rules.supportSuggested() && llmAllowed(userId)) {
            Optional<String> reply = ai.chat(SYSTEM_PROMPT + "\nCoaching style: " + us.getCoachingStyle() + "\nFACTS (from the user's own records):\n"
                    + factsText(f), history, r.message(), 0.4);
            if (reply.isPresent()) {
                text = reply.get();
                mode = "AI";
            }
        }
        Instant now = clock.instant();
        if (keep) {
            if (conversationId == null) {
                conversationId = Ids.newId();
                Db.update(jdbc, "INSERT INTO ai_conversations (id, user_id, title, created_at, updated_at) VALUES (?,?,?,?,?)",
                        conversationId, userId, cut(r.message().trim(), 120), now, now);
            } else {
                Db.update(jdbc, "UPDATE ai_conversations SET updated_at = ? WHERE id = ?", now, conversationId);
            }
            Db.update(jdbc, "INSERT INTO ai_messages (id, conversation_id, user_id, role, content, created_at) VALUES (?,?,?,'USER',?,?)",
                    Ids.newId(), conversationId, userId, r.message().trim(), now);
            Db.update(jdbc, "INSERT INTO ai_messages (id, conversation_id, user_id, role, content, mode, provider, model, created_at) VALUES (?,?,?,'ASSISTANT',?,?,?,?,?)",
                    Ids.newId(), conversationId, userId, text, mode, "AI".equals(mode) ? ai.provider() : null, "AI".equals(mode) ? ai.model() : null,
                    now.plusMillis(1));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("conversationId", keep ? conversationId : null);
        out.put("reply", text);
        out.put("mode", mode);
        out.put("intent", rules.intent());
        out.put("actions", rules.actions());
        out.put("supportSuggested", rules.supportSuggested());
        out.put("saved", keep);
        return out;
    }

    /** Compact, aggregate-only description of the user's situation for the model. */
    @SuppressWarnings("unchecked")
    String factsText(Map<String, Object> f) {
        Map<String, Object> slim = new LinkedHashMap<>();
        for (String k : List.of("today", "focus14", "interruptions14", "bestHour", "topDistractions", "planToday", "planVsActual",
                "activeTopGoals", "learning14", "activePaths", "entertainment7", "lateEntertainmentDays", "focusHeavyDays")) {
            slim.put(k, f.get(k));
        }
        slim.put("goals", ((List<Map<String, Object>>) f.get("goals")).stream().limit(6).toList());
        slim.put("habits", ((List<Map<String, Object>>) f.get("habits")).stream().map(h -> Map.of("title", h.get("title"), "kind", h.get("kind"),
                "consistency30d", ((com.momentum.habit.HabitMath.Stats) h.get("stats")).consistency())).toList());
        try {
            return mapper.writeValueAsString(slim);
        } catch (JsonProcessingException e) {
            return "{}";
        }
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> conversations(String userId) {
        return Db.list(jdbc, "SELECT id, title, created_at AS \"createdAt\", updated_at AS \"updatedAt\" FROM ai_conversations WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50", userId);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> conversation(String userId, String id) {
        Map<String, Object> c = Db.one(jdbc, "SELECT id, title, created_at AS \"createdAt\" FROM ai_conversations WHERE id = ? AND user_id = ?", id, userId)
                .orElseThrow(() -> ApiException.notFound("Conversation"));
        c.put("messages", Db.list(jdbc, "SELECT id, role, content, mode, created_at AS \"createdAt\" FROM ai_messages WHERE conversation_id = ? ORDER BY created_at", id));
        return c;
    }

    @Transactional
    public void deleteConversation(String userId, String id) {
        Db.requireOwned(jdbc, "ai_conversations", id, userId, "Conversation");
        Db.update(jdbc, "DELETE FROM ai_conversations WHERE id = ? AND user_id = ?", id, userId);
    }

    @Transactional
    public int deleteAllConversations(String userId) {
        return Db.update(jdbc, "DELETE FROM ai_conversations WHERE user_id = ?", userId);
    }

    /** Applies each user's AI retention setting (0 = keep). */
    @Scheduled(fixedDelay = 6 * 3600 * 1000L, initialDelay = 60_000)
    @Transactional
    public void applyRetention() {
        int n = jdbc.update("""
                DELETE FROM ai_conversations c USING user_settings s WHERE s.user_id = c.user_id AND s.ai_retention_days > 0
                  AND c.updated_at < now() - make_interval(days => s.ai_retention_days)""");
        if (n > 0) {
            log.info("AI retention: removed {} old conversation(s)", n);
        }
    }

    // ------------------------------------------------------------------ experiments

    @Transactional(readOnly = true)
    public List<Map<String, Object>> experiments(String userId) {
        List<Map<String, Object>> list = Db.list(jdbc, """
                SELECT id, title, hypothesis, action, metric, start_date AS "startDate", end_date AS "endDate", baseline, result, helped, status,
                       note, created_at AS "createdAt" FROM experiments WHERE user_id = ? ORDER BY (status = 'RUNNING') DESC, created_at DESC""", userId);
        LocalDate today = settings.today(userId);
        for (Map<String, Object> e : list) {
            if ("RUNNING".equals(e.get("status"))) {
                LocalDate start = (LocalDate) e.get("startDate");
                LocalDate end = (LocalDate) e.get("endDate");
                e.put("current", start.isAfter(today) ? null : metric(userId, (String) e.get("metric"), start, end.isBefore(today) ? end : today));
            }
        }
        return list;
    }

    @Transactional
    public List<Map<String, Object>> createExperiment(String userId, ExperimentRequest r) {
        if (r.endDate().isBefore(r.startDate()) || ChronoUnit.DAYS.between(r.startDate(), r.endDate()) > 60) {
            throw ApiException.validation("endDate", "an experiment runs between 1 and 60 days");
        }
        long len = ChronoUnit.DAYS.between(r.startDate(), r.endDate()) + 1;
        BigDecimal baseline = metric(userId, r.metric(), r.startDate().minusDays(len), r.startDate().minusDays(1));
        Instant now = clock.instant();
        Db.update(jdbc, """
                INSERT INTO experiments (id, user_id, title, hypothesis, action, metric, start_date, end_date, baseline, status, created_at, updated_at)
                VALUES (?,?,?,?,?,?,?,?,?,'RUNNING',?,?)""", Ids.newId(), userId, r.title().trim(), Db.blankToNull(r.hypothesis()),
                r.action().trim(), r.metric(), r.startDate(), r.endDate(), baseline, now, now);
        return experiments(userId);
    }

    /** Finishes an experiment: compares the period with the equally long period before it. */
    @Transactional
    public List<Map<String, Object>> finishExperiment(String userId, String id, String note, boolean abandon) {
        Map<String, Object> e = Db.one(jdbc, "SELECT metric, start_date AS s, end_date AS e, baseline FROM experiments WHERE id = ? AND user_id = ?", id, userId)
                .orElseThrow(() -> ApiException.notFound("Experiment"));
        LocalDate today = settings.today(userId);
        LocalDate end = ((LocalDate) e.get("e")).isBefore(today) ? (LocalDate) e.get("e") : today;
        BigDecimal result = abandon ? null : metric(userId, (String) e.get("metric"), (LocalDate) e.get("s"), end);
        Boolean helped = result == null || e.get("baseline") == null ? null
                : improved((String) e.get("metric"), (BigDecimal) e.get("baseline"), result);
        Db.update(jdbc, "UPDATE experiments SET status = ?, result = ?, helped = ?, note = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                abandon ? "ABANDONED" : "FINISHED", result, helped, Db.blankToNull(note), clock.instant(), id, userId);
        return experiments(userId);
    }

    /** Lower is better for interruptions and entertainment; higher is better for everything else. */
    public static boolean improved(String metric, BigDecimal baseline, BigDecimal result) {
        int c = result.compareTo(baseline);
        return metric.equals("INTERRUPTIONS") || metric.equals("ENTERTAINMENT_MINUTES") ? c < 0 : c > 0;
    }

    /** Daily averages over [from, to] from real records. */
    BigDecimal metric(String userId, String metric, LocalDate from, LocalDate to) {
        long days = ChronoUnit.DAYS.between(from, to) + 1;
        BigDecimal value = switch (metric) {
            case "FOCUS_MINUTES" -> BigDecimal.valueOf(Db.count(jdbc, """
                    SELECT coalesce(sum(focused_seconds),0) / 60 FROM focus_sessions WHERE user_id = ? AND local_date BETWEEN ? AND ?
                      AND status IN ('COMPLETED','ABANDONED')""", userId, from, to));
            case "INTERRUPTIONS" -> BigDecimal.valueOf(Db.count(jdbc,
                    "SELECT count(*) FROM distraction_events WHERE user_id = ? AND local_date BETWEEN ? AND ?", userId, from, to));
            case "LEARNING_MINUTES" -> BigDecimal.valueOf(Db.count(jdbc,
                    "SELECT coalesce(sum(minutes),0) FROM learning_sessions WHERE user_id = ? AND local_date BETWEEN ? AND ?", userId, from, to));
            case "ENTERTAINMENT_MINUTES" -> BigDecimal.valueOf(Db.count(jdbc, """
                    SELECT coalesce(sum(extract(epoch FROM (e.ended_at - e.started_at))),0)::bigint / 60 FROM time_entries e
                    JOIN activity_categories c ON c.id = e.category_id WHERE e.user_id = ? AND c.kind = 'ENTERTAINMENT' AND e.ended_at IS NOT NULL
                      AND (e.started_at AT TIME ZONE ?)::date BETWEEN ? AND ?""", userId, settings.zone(userId).getId(), from, to));
            case "HABIT_CONSISTENCY" -> {
                Map<String, Object> h = Db.one(jdbc, """
                        SELECT count(*) FILTER (WHERE status = 'DONE') AS d, count(*) FILTER (WHERE status = 'PARTIAL') AS p, count(*) FILTER (WHERE status IN ('MISSED','SLIP')) AS m
                        FROM habit_logs WHERE user_id = ? AND log_date BETWEEN ? AND ?""", userId, from, to).orElseThrow();
                long total = Db.longVal(h.get("d")) + Db.longVal(h.get("p")) + Db.longVal(h.get("m"));
                yield total == 0 ? BigDecimal.ZERO : BigDecimal.valueOf((Db.longVal(h.get("d")) + Db.longVal(h.get("p")) * 0.5) * 100.0 / total);
            }
            default -> throw ApiException.badRequest("Unknown metric");
        };
        return metric.equals("HABIT_CONSISTENCY") ? value.setScale(2, RoundingMode.HALF_UP)
                : value.divide(BigDecimal.valueOf(days), 2, RoundingMode.HALF_UP);
    }

    private static String cut(String s, int max) {
        return s == null ? null : s.length() > max ? s.substring(0, max) : s;
    }
}
