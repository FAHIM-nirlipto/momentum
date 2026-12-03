package com.momentum.academy;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

public final class AcademyDtos {

    private AcademyDtos() {
    }

    /** trackCode null = an empty custom path the user fills in themselves. */
    public record PathRequest(
            @Size(max = 40) String trackCode,
            @Size(max = 36) String goalId,
            @NotBlank @Size(max = 120) String title,
            @Size(max = 500) String why,
            @Min(0) @Max(4) int currentLevel,
            @Min(1) @Max(4) int targetLevel,
            @Min(15) @Max(3000) int weeklyMinutes) {
    }

    public record PathUpdateRequest(
            @Size(max = 36) String goalId,
            @NotBlank @Size(max = 120) String title,
            @Size(max = 500) String why,
            @Min(1) @Max(4) int targetLevel,
            @Min(15) @Max(3000) int weeklyMinutes,
            @NotBlank @Pattern(regexp = "ACTIVE|PAUSED|COMPLETED|ARCHIVED") String status) {
    }

    public record ModuleRequest(@NotBlank @Size(max = 120) String title, @Size(max = 500) String summary,
                                @Min(1) @Max(4) int level, @Size(max = 6) List<@NotBlank @Size(max = 200) String> checks) {
    }

    public static final String ITEM_KINDS = "LESSON|EXERCISE|PROJECT|PRACTICE|READING";

    public record ItemRequest(
            @NotBlank @Pattern(regexp = ITEM_KINDS) String kind,
            @NotBlank @Size(max = 160) String title,
            @Size(max = 1000) String detail,
            @Size(max = 500) @Pattern(regexp = "^https?://.+") String resourceUrl,
            @Size(max = 120) String resourceName,
            @Min(1) @Max(6000) Integer estMinutes) {
    }

    public record ItemStatusRequest(@NotBlank @Pattern(regexp = "TODO|DOING|DONE|SKIPPED") String status,
                                    @Size(max = 1000) String evidence) {
    }

    public static final String ACTIVITIES = "ACTIVE_RECALL|PRACTICE|PROJECT|READING|VIDEO|REVIEW|TEACHING";

    public record ReviewRequest(@NotBlank @Pattern(regexp = "EASY|OK|HARD") String recall) {
    }

    /** target = the specific sub-skill practised (deliberate practice works on one weakness at a time). */
    public record SessionRequest(
            @Size(max = 36) String itemId,
            @Size(max = 36) String focusSessionId,
            @NotBlank @Pattern(regexp = ACTIVITIES) String activity,
            @Size(max = 200) String target,
            @Min(1) @Max(720) int minutes,
            @Size(max = 1000) String whatLearned,
            @Size(max = 500) String struggledWith,
            @Min(1) @Max(5) Integer difficulty) {
    }

    /**
     * SELF_RUBRIC: one score per module check (0 = can't yet, 1 = with help, 2 = confidently without help).
     * PROJECT_REVIEW: requires a finished project item with evidence; score is the user's honest rating.
     * AI_QUIZ: number of questions answered correctly (self-marked against the model's answers).
     */
    public record AssessmentRequest(
            @NotBlank @Pattern(regexp = "SELF_RUBRIC|PROJECT_REVIEW|AI_QUIZ") String kind,
            @Size(max = 10) List<@NotNull @Min(0) @Max(2) Integer> rubric,
            @Min(0) @Max(100) Integer score,
            @Min(0) @Max(20) Integer correct,
            @Min(1) @Max(20) Integer total,
            @Size(max = 1000) String notes) {
    }
}
