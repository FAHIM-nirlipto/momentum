package com.momentum.onboarding;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

public final class OnboardingDtos {

    private OnboardingDtos() {
    }

    public record OnboardingRequest(
            @NotEmpty @Size(max = 5) List<@Pattern(regexp = "FOCUS|HABITS|PURPOSE|TIME|SKILLS") String> focusAreas,
            @Size(max = 160) String mainGoal,
            @Size(max = 500) String goalWhy,
            @Pattern(regexp = "CAREER|LEARNING|HEALTH|RELATIONSHIPS|FINANCE|SPIRITUAL|PERSONAL|OTHER") String goalCategory,
            @Size(max = 8) List<@Pattern(regexp = "SHORT_ATTENTION|PROCRASTINATION|PHONE|NO_DIRECTION|INCONSISTENT|TIRED|OVERWHELMED|PASSIVE_LEARNING") String> struggles,
            @Size(max = 12) List<@Pattern(regexp = "SOCIAL_MEDIA|VIDEO|MESSAGING|BROWSING|ENTERTAINMENT|NOTIFICATION|PEOPLE|THOUGHT|FATIGUE|HUNGER|BOREDOM|OTHER") String> distractions,
            @Size(max = 120) String habitToBuild,
            @Size(max = 200) String habitCue,
            @Size(max = 200) String habitMinimum,
            @Size(max = 120) String habitToReduce,
            @Size(max = 40) String skillTrack,
            @Min(0) @Max(3) Integer skillLevel,
            @Min(0) @Max(720) int dailyGrowthMinutes,
            @Min(0) @Max(1439) int wakeMinute,
            @Min(0) @Max(1439) int sleepMinute,
            @Min(0) @Max(1439) int workStartMinute,
            @Min(0) @Max(1439) int workEndMinute,
            @NotBlank @Pattern(regexp = "GENTLE|DIRECT|ANALYTICAL") String coachingStyle,
            @Size(max = 64) String timezone) {
    }
}
