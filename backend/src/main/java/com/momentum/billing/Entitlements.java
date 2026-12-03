package com.momentum.billing;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Feature entitlements per plan. Core personal-growth features (goals, planning, focus, habits, behaviour plans,
 * time tracking, journal, reviews, rules-based coach, basic analytics, data export) are free forever and are not
 * listed here - only the extras are gated. Payment providers are not integrated yet; plans are set by an admin.
 */
public final class Entitlements {

    private Entitlements() {
    }

    public enum Feature {
        /** Chat with a configured language model (the rules-based coach is free). */
        AI_COACH_LLM,
        /** AI-generated practice quizzes for learning modules (rubric self-assessment is free). */
        AI_QUIZ,
        /** Monthly growth report and 90/365-day analytics ranges. */
        ADVANCED_ANALYTICS,
        /** More than {@link #FREE_ACTIVE_PATHS} active learning paths. */
        UNLIMITED_PATHS,
        /** Creating more than one accountability group. */
        GROUPS_PLUS
    }

    public static final int FREE_ACTIVE_PATHS = 2;

    private static final Map<String, Set<Feature>> PLAN_FEATURES = Map.of(
            "FREE", Set.of(),
            "PREMIUM", Set.of(Feature.AI_COACH_LLM, Feature.AI_QUIZ, Feature.ADVANCED_ANALYTICS, Feature.UNLIMITED_PATHS),
            "PRO", Set.of(Feature.values()),
            "TEAM", Set.of(Feature.values()));

    public static boolean has(String plan, Feature f) {
        return PLAN_FEATURES.getOrDefault(plan == null ? "FREE" : plan, Set.of()).contains(f);
    }

    public static Set<Feature> features(String plan) {
        return PLAN_FEATURES.getOrDefault(plan == null ? "FREE" : plan, Set.of());
    }

    /** Public plan catalogue (no prices: billing is not live). */
    public static List<Map<String, Object>> catalog() {
        return List.of(
                plan("FREE", "Free", "Everything you need to grow: goals, planner, deep focus, habits, behaviour plans, time tracking, "
                        + "journal, weekly reviews, rules-based coach, skill roadmaps (2 active), analytics and full data export."),
                plan("PREMIUM", "Premium", "Adds the AI coach (when a model is configured), AI practice quizzes, advanced analytics "
                        + "and unlimited learning paths."),
                plan("PRO", "Professional", "Everything in Premium plus additional accountability groups."),
                plan("TEAM", "Teams", "For organisations: shared programmes with privacy-respecting aggregate insights (roadmap)."));
    }

    private static Map<String, Object> plan(String code, String name, String description) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", code);
        m.put("name", name);
        m.put("description", description);
        m.put("features", features(code).stream().map(Enum::name).sorted().toList());
        return m;
    }
}
