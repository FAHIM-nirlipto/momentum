package com.momentum.distraction;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public final class DistractionDtos {

    private DistractionDtos() {
    }

    public record ItemRequest(
            @NotBlank @Pattern(regexp = "WEBSITE|APP|ACTIVITY") String kind,
            @NotBlank @Size(max = 200) String pattern,
            @Size(max = 80) String label,
            @NotBlank @Pattern(regexp = "FOCUS_BLOCK|SCHEDULE|ALWAYS|LIMIT|WARN") String rule,
            @Min(1) @Max(1440) Integer dailyLimitMinutes,
            boolean allowInBreaks,
            boolean enabled) {
    }

    public record ScheduleRequest(
            @NotBlank @Size(max = 80) String label,
            @Min(1) @Max(127) int daysMask,
            @Min(0) @Max(1439) int startMinute,
            @Min(0) @Max(1439) int endMinute,
            boolean strict,
            boolean enabled) {
    }

    public record OverrideRequest(@NotBlank @Size(max = 200) String pattern, @NotBlank @Size(min = 3, max = 300) String reason,
                                  @Min(1) @Max(120) int minutes) {
    }

    public record TokenRequest(@NotBlank @Size(max = 60) String label) {
    }

    /** Opt-in usage report from the extension: seconds spent today on ONE pattern from the user's own list. */
    public record UsageReport(LocalDate date, @NotBlank @Size(max = 200) String pattern, @Min(0) @Max(86400) int seconds,
                              @Min(0) @Max(100000) int blockedAttempts) {
    }
}
