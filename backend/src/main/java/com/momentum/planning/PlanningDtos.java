package com.momentum.planning;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public final class PlanningDtos {

    private PlanningDtos() {
    }

    public record TaskRequest(
            @NotBlank @Size(max = 200) String title,
            @Size(max = 2000) String notes,
            @Size(max = 36) String goalId,
            @Size(max = 36) String milestoneId,
            @Size(max = 36) String categoryId,
            @Min(1) @Max(3) int priority,
            @Min(1) @Max(1440) Integer estimateMinutes,
            LocalDate dueDate,
            LocalDate scheduledDate) {
    }

    public record TaskStatusRequest(@NotBlank @Pattern(regexp = "TODO|IN_PROGRESS|DONE|SKIPPED|CANCELLED") String status) {
    }

    public record PlanRequest(
            @Size(max = 300) String mainOutcome,
            @Size(max = 36) String priority1TaskId,
            @Size(max = 36) String priority2TaskId,
            @Size(max = 36) String priority3TaskId,
            @Min(0) @Max(960) int plannedFocusMinutes,
            @Size(max = 300) String restNote,
            @Size(max = 300) String intention) {
    }

    public static final String BLOCK_KINDS = "TASK|FOCUS|HABIT|LEARNING|BREAK|REST|PERSONAL|UNAVAILABLE";

    public record BlockRequest(
            @Min(0) @Max(1439) int startMinute,
            @Min(1) @Max(1440) int endMinute,
            @NotBlank @Pattern(regexp = BLOCK_KINDS) String kind,
            @NotBlank @Size(max = 160) String label,
            @Size(max = 36) String taskId) {
    }

    /** Hourly accountability answer. RESCHEDULED moves the block to the given start minute (same length). */
    public record BlockStatusRequest(
            @NotBlank @Pattern(regexp = "PLANNED|STARTED|DONE|PARTLY|SKIPPED|RESCHEDULED|UNAVAILABLE") String status,
            @Size(max = 500) String reviewNote,
            @Min(0) @Max(1439) Integer rescheduleToMinute,
            LocalDate rescheduleToDate) {
    }
}
