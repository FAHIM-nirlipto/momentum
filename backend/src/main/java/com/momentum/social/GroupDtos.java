package com.momentum.social;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public final class GroupDtos {

    private GroupDtos() {
    }

    public record GroupRequest(@NotBlank @Size(max = 80) String name, @Size(max = 500) String description,
                               @Min(2) @Max(20) int maxMembers) {
    }

    public record JoinRequest(@NotBlank @Size(min = 6, max = 12) String inviteCode) {
    }

    public record SharingRequest(boolean shareFocus, boolean shareHabits, boolean shareLearning) {
    }

    public record PostRequest(@NotBlank @Pattern(regexp = "CHECKIN|PROGRESS|ENCOURAGE|QUESTION") String kind,
                              @NotBlank @Size(max = 1000) String body) {
    }

    public record ChallengeRequest(@NotBlank @Size(max = 120) String title,
                                   @NotBlank @Pattern(regexp = "FOCUS_MINUTES|HABIT_DAYS|LEARNING_MINUTES") String metric,
                                   @Min(1) @Max(100000) int target, @NotNull LocalDate startDate, @NotNull LocalDate endDate) {
    }

    public record JoinChallengeRequest(boolean join) {
    }

    public record CheerRequest(@NotBlank @Size(max = 60) String displayName) {
    }
}
