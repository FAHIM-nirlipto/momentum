package com.momentum.goal;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

public final class GoalDtos {

    private GoalDtos() {
    }

    public static final String LEVELS = "VISION|LONG_TERM|YEARLY|QUARTERLY|MONTHLY|WEEKLY";
    public static final String CATEGORIES = "CAREER|LEARNING|HEALTH|RELATIONSHIPS|FINANCE|SPIRITUAL|PERSONAL|OTHER";

    public record GoalRequest(
            @Size(max = 36) String parentId,
            @NotBlank @Pattern(regexp = LEVELS) String level,
            @NotBlank @Size(max = 160) String title,
            @Size(max = 2000) String description,
            @Size(max = 1000) String why,
            @Size(max = 1000) String successCriteria,
            @Size(max = 300) String obstacle,
            @Size(max = 300) String ifThenPlan,
            @Pattern(regexp = "OWN|MIXED|EXTERNAL") String motivationType,
            @NotBlank @Pattern(regexp = CATEGORIES) String category,
            @Min(1) @Max(3) int priority,
            @Min(1) @Max(5) int difficulty,
            LocalDate startDate,
            LocalDate targetDate,
            @DecimalMin("0") @DecimalMax("99999") BigDecimal estimatedHours,
            @Min(0) @Max(100) Integer manualProgress) {
    }

    public record StatusRequest(@NotBlank @Pattern(regexp = "ACTIVE|PAUSED|COMPLETED|DROPPED|ARCHIVED") String status) {
    }

    public record MilestoneRequest(@NotBlank @Size(max = 160) String title, LocalDate dueDate) {
    }

    public record ToggleRequest(boolean done) {
    }

    public record DependencyRequest(@NotBlank @Size(max = 36) String dependsOnId) {
    }

    public record ReviewRequest(@NotNull Boolean stillRelevant, @Size(max = 1000) String note, LocalDate adjustTargetDate) {
    }
}
