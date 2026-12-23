package com.momentum.reflection;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

public final class ReflectionDtos {

    private ReflectionDtos() {
    }

    public record DailyReviewRequest(
            @Size(max = 2000) String accomplished,
            @Size(max = 2000) String learned,
            @Size(max = 1000) String lostTime,
            @Size(max = 1000) String distractedBy,
            @Size(max = 1000) String habitsNote,
            @Size(max = 1000) String improve,
            @Size(max = 1000) String grateful,
            @Size(max = 8000) String body,
            @Min(1) @Max(5) Integer mood,
            @Min(1) @Max(5) Integer energy,
            @Pattern(regexp = "YES|PARTLY|NO") String highlightDone) {
    }

    public record FreeEntryRequest(LocalDate date, @NotBlank @Size(max = 8000) String body,
                                   @Min(1) @Max(5) Integer mood, @Min(1) @Max(5) Integer energy) {
    }

    public record WeeklyReviewRequest(@Size(max = 2000) String wins, @Size(max = 2000) String challenges,
                                      @Size(max = 2000) String lessons, @Size(max = 2000) String nextFocus,
                                      @Size(max = 30) List<@Valid Decision> decisions,
                                      @Min(1) @Max(5) Integer selfRating) {
    }

    /** "Stop doing" step: keep, shrink (resize it), pause or drop a habit / goal. PAUSE and DROP are applied right away. */
    public record Decision(@NotBlank @Pattern(regexp = "HABIT|GOAL") String type,
                           @NotBlank @Size(max = 36) String id,
                           @Size(max = 160) String title,
                           @NotBlank @Pattern(regexp = "KEEP|SHRINK|PAUSE|DROP") String decision) {
    }
}
