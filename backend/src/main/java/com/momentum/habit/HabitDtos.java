package com.momentum.habit;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public final class HabitDtos {

    private HabitDtos() {
    }

    public record HabitRequest(
            @NotBlank @Pattern(regexp = "BUILD|REDUCE") String kind,
            @NotBlank @Size(max = 120) String title,
            @Size(max = 200) String identityStatement,
            @Size(max = 200) String cue,
            @Size(max = 120) String location,
            @Size(max = 200) String pairWith,
            @Size(max = 300) String obstacle,
            @Size(max = 36) String stackAfterHabitId,
            @Size(max = 300) String currentBehavior,
            @Size(max = 300) String desiredBehavior,
            @Size(max = 500) String motivation,
            @Size(max = 500) String environment,
            @Size(max = 200) String minimumAction,
            @Size(max = 200) String fullAction,
            @Size(max = 200) String reward,
            @Size(max = 500) String recoveryPlan,
            @Min(1) @Max(5) int difficulty,
            @NotBlank @Pattern(regexp = "DAILY|SPECIFIC_DAYS|WEEKLY_TIMES") String schedule,
            @Min(1) @Max(127) int daysMask,
            @Min(1) @Max(7) Integer timesPerWeek,
            @Min(1) @Max(1440) Integer targetMinutes,
            @Min(0) @Max(1439) Integer preferredMinute,
            boolean reminderEnabled,
            @Size(max = 36) String goalId,
            @Size(max = 36) String categoryId,
            LocalDate startDate) {
    }

    public record StatusRequest(@NotBlank @Pattern(regexp = "ACTIVE|PAUSED|ARCHIVED") String status) {
    }

    public record LogRequest(
            @NotNull LocalDate date,
            @NotBlank @Pattern(regexp = "DONE|PARTIAL|SKIPPED|MISSED|RESCHEDULED|SLIP") String status,
            @Min(0) @Max(1440) Integer minutes,
            LocalDate rescheduledTo,
            @Size(max = 500) String note,
            @Pattern(regexp = "NO_PROMPT|TOO_HARD|LOW_MOTIVATION|NO_TIME|UNWELL|OTHER") String missReason) {
    }

    /** Four statements rated 1 (disagree) .. 7 (agree): I do it automatically / without thinking / without
     *  having to consciously remember / before I realise I am doing it. */
    public record AutomaticityRequest(@NotNull @Size(min = 4, max = 4) java.util.List<@NotNull @Min(1) @Max(7) Integer> answers) {
    }
}
