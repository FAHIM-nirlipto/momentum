package com.momentum.user.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public final class ProfileDtos {

    private ProfileDtos() {
    }

    public static final String AVATARS = "sprout|oak|pine|lotus|cactus|fern|maple|bamboo";

    public record ProfileDto(String id, String username, String email, String displayName, String bio, String avatar,
                             List<String> roles, boolean onboarded, Instant memberSince) {
    }

    public record UpdateProfileRequest(@NotBlank @Size(max = 60) String displayName, @Size(max = 500) String bio,
                                       @Pattern(regexp = AVATARS) String avatar) {
    }

    public record DeleteAccountRequest(@NotBlank @Size(max = 100) String password) {
    }
}
