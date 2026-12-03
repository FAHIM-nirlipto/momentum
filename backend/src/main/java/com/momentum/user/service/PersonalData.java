package com.momentum.user.service;

import java.util.List;

/**
 * Every table holding a user's private records (each has a user_id column with ON DELETE CASCADE). Used by the
 * data export and by "erase my records". Keep this list in sync with new migrations - SecurityPrivacyIntegrationTest fails
 * when a table with a user_id column is missing here.
 */
public final class PersonalData {

    private PersonalData() {
    }

    /** Tables exported and erased, in an order that is safe for deletion (children first). */
    public static final List<String> TABLES = List.of(
            "challenge_participants", "group_posts", "experiments", "ai_recommendations", "ai_messages", "ai_conversations",
            "xp_events", "user_achievements", "weekly_reviews", "journal_entries",
            "learning_reviews", "assessments", "learning_sessions", "learning_items", "learning_modules", "learning_paths",
            "time_audits", "time_entries",
            "behavior_actions", "behavior_events", "replacement_behaviors", "behavior_triggers", "behavior_plans", "habit_automaticity_checks", "habit_logs", "habits",
            "site_usage", "access_overrides", "focus_schedules", "distraction_items", "distraction_events", "focus_sessions",
            "time_blocks", "daily_plans", "tasks", "goal_reviews", "goal_dependencies", "goal_milestones", "goals",
            "activity_categories", "notifications", "push_subscriptions", "user_onboarding");

    /**
     * Tables that belong to the account itself (kept by "erase my records", removed with the account). Groups the user
     * owns and their membership rows go with the account; challenges they created go with their groups.
     */
    public static final List<String> ACCOUNT_TABLES = List.of(
            "user_profiles", "user_settings", "notification_preferences", "user_sessions", "account_tokens", "user_roles",
            "subscriptions", "api_tokens", "group_members", "accountability_groups", "challenges");
}
