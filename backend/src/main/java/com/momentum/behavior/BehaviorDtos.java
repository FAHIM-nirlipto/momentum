package com.momentum.behavior;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public final class BehaviorDtos {

    private BehaviorDtos() {
    }

    public static final String NEEDS = "BOREDOM|STRESS|FATIGUE|LONELINESS|AVOIDANCE|HABIT|CURIOSITY|REWARD|OTHER";

    /** The 9-step workflow is edited progressively; every field except the behaviour itself is optional. */
    public record PlanRequest(
            @NotBlank @Size(max = 200) String behavior,
            @Size(max = 36) String habitId,
            @Size(max = 300) String whenItHappens,
            @Size(max = 300) String rewardObtained,
            @Pattern(regexp = NEEDS) String underlyingNeed,
            @Size(max = 1000) String hideCue,
            @Size(max = 1000) String reframe,
            @Size(max = 1000) String frictionUp,
            @Size(max = 1000) String frictionDown,
            @Size(max = 1000) String consequence,
            @Size(max = 200) String target,
            @Min(0) @Max(1440) Integer dailyLimitMinutes,
            @Min(0) @Max(1440) Integer baselineMinutes,
            @Min(1) @Max(3) int severity,
            @Min(1) @Max(9) int step,
            @Size(max = 1000) String reviewNote) {
    }

    public record StatusRequest(@NotBlank @Pattern(regexp = "ACTIVE|PAUSED|ARCHIVED") String status) {
    }

    public record TriggerRequest(@NotBlank @Pattern(regexp = "TIME|PLACE|EMOTION|PEOPLE|ACTION|DEVICE") String kind,
                                 @NotBlank @Size(max = 200) String description) {
    }

    public record ActionRequest(@NotBlank @Size(max = 200) String description) {
    }

    public record ActionDoneRequest(boolean done) {
    }

    public record ReplacementRequest(@NotBlank @Size(max = 200) String description) {
    }

    /** An urge (resisted = true) or a slip (resisted = false). helped: did the replacement help? */
    public record EventRequest(
            @NotNull Boolean resisted,
            @Min(0) @Max(1440) int minutes,
            @Size(max = 36) String triggerId,
            @Size(max = 36) String replacementId,
            Boolean helped,
            @Pattern(regexp = NEEDS) String feeling,
            @Size(max = 500) String note) {
    }
}
