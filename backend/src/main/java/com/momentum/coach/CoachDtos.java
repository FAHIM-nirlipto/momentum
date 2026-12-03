package com.momentum.coach;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public final class CoachDtos {

    private CoachDtos() {
    }

    public record ChatRequest(@Size(max = 36) String conversationId, @NotBlank @Size(max = 2000) String message) {
    }

    public record DecisionRequest(@NotBlank @Pattern(regexp = "ACCEPTED|DISMISSED|DONE") String status) {
    }

    public record ExperimentRequest(
            @NotBlank @Size(max = 160) String title,
            @Size(max = 500) String hypothesis,
            @NotBlank @Size(max = 500) String action,
            @NotBlank @Pattern(regexp = "FOCUS_MINUTES|INTERRUPTIONS|HABIT_CONSISTENCY|ENTERTAINMENT_MINUTES|LEARNING_MINUTES") String metric,
            @NotNull LocalDate startDate,
            @NotNull LocalDate endDate) {
    }

    public record FinishRequest(@Size(max = 1000) String note, boolean abandon) {
    }
}
