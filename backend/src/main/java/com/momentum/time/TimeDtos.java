package com.momentum.time;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class TimeDtos {

    private TimeDtos() {
    }

    public record EntryRequest(
            @NotBlank @Size(max = 36) String categoryId,
            @Size(max = 36) String taskId,
            @Size(max = 300) String description,
            @NotNull Instant startedAt,
            @NotNull Instant endedAt,
            @Pattern(regexp = "MEANINGFUL|NEUTRAL|UNNECESSARY") String valueRating) {
    }

    public record TimerStartRequest(@NotBlank @Size(max = 36) String categoryId, @Size(max = 36) String taskId,
                                    @Size(max = 300) String description) {
    }

    /** endAt lets the user trim an idle tail ("I stopped working at 15:10"). */
    public record TimerStopRequest(Instant endAt) {
    }

    public record RatingRequest(@Pattern(regexp = "MEANINGFUL|NEUTRAL|UNNECESSARY") String valueRating) {
    }

    public static final String KINDS = "FOCUS|LEARNING|WORK|HEALTH|RELATIONSHIPS|SPIRITUAL|ESSENTIAL|REST|ENTERTAINMENT|SLEEP|OTHER";

    public record CategoryRequest(@NotBlank @Size(max = 40) String label, @NotBlank @Pattern(regexp = KINDS) String kind,
                                  @NotBlank @Pattern(regexp = "^#[0-9a-fA-F]{6}$") String color) {
    }

    public record AuditRequest(@Size(max = 1000) String whereItWent, @Size(max = 1000) String meaningful,
                               @Size(max = 1000) String unnecessary, @Size(max = 1000) String changeNext) {
    }
}
