package com.momentum.focus;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public final class FocusDtos {

    private FocusDtos() {
    }

    /** mode TIMER needs plannedMinutes; OPEN is a continuous deep-work session without a countdown. */
    public record StartRequest(
            @Size(max = 36) String taskId,
            @Size(max = 36) String goalId,
            @NotBlank @Size(max = 300) String intention,
            @NotBlank @Pattern(regexp = "TIMER|OPEN") String mode,
            @Min(1) @Max(480) Integer plannedMinutes,
            @Min(0) @Max(60) Integer breakMinutes,
            @Pattern(regexp = "NONE|RAIN|BROWN|WHITE") String sound,
            boolean ritualDone,
            @Pattern(regexp = "DEEP|SHALLOW") String depth) {
    }

    public record CompleteRequest(
            @Pattern(regexp = "YES|PARTLY|NO") String outcome,
            @Min(1) @Max(5) Integer quality,
            @Min(1) @Max(5) Integer energy,
            @Size(max = 1000) String reviewNote,
            boolean markTaskDone,
            @Size(max = 500) String parkNote) {
    }

    /** parkNote: where you stopped and the very next step (reduces attention residue, makes resuming easy). */
    public record AbandonRequest(@Size(max = 1000) String reviewNote, @Size(max = 500) String parkNote) {
    }

    public record ExtendRequest(@Min(1) @Max(120) int minutes) {
    }

    public static final String CATEGORIES = "SOCIAL_MEDIA|VIDEO|MESSAGING|BROWSING|ENTERTAINMENT|NOTIFICATION|PEOPLE|THOUGHT|FATIGUE|HUNGER|BOREDOM|OTHER";

    /** Two taps: category is required, everything else optional. triggerSource defaults to the category's usual source. */
    public record DistractionRequest(
            @NotBlank @Pattern(regexp = CATEGORIES) String category,
            @Pattern(regexp = "INTERNAL|EXTERNAL") String triggerSource,
            boolean actedOn,
            @Min(0) @Max(600) int minutesLost,
            @Size(max = 300) String note,
            boolean toInbox) {
    }
}
