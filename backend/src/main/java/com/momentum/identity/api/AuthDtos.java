package com.momentum.identity.api;

import com.momentum.user.api.SettingsDtos.SettingsDto;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

public final class AuthDtos {

    private AuthDtos() {
    }

    public static final String PASSWORD_REGEX = "^(?=.*[A-Za-z])(?=.*\\d).{8,100}$";
    public static final String PASSWORD_MESSAGE = "must be 8-100 characters with at least one letter and one digit";

    public record RegisterRequest(
            @NotBlank @Email(message = "must be a valid email") @Size(max = 254) String email,
            @NotBlank @Pattern(regexp = "^[A-Za-z0-9_]{3,20}$", message = "must be 3-20 letters, digits or underscores") String username,
            @NotBlank @Size(max = 60) String displayName,
            @NotBlank @Pattern(regexp = PASSWORD_REGEX, message = PASSWORD_MESSAGE) String password,
            @Size(max = 64) String timezone) {
    }

    public record LoginRequest(@NotBlank @Size(max = 254) String login, @NotBlank @Size(max = 100) String password) {
    }

    public record ForgotPasswordRequest(@NotBlank @Email(message = "must be a valid email") String email) {
    }

    public record ResetPasswordRequest(@NotBlank @Size(max = 200) String token,
                                       @NotBlank @Pattern(regexp = PASSWORD_REGEX, message = PASSWORD_MESSAGE) String password) {
    }

    public record VerifyEmailRequest(@NotBlank @Size(max = 200) String token) {
    }

    public record ChangePasswordRequest(@NotBlank @Size(max = 100) String currentPassword,
                                        @NotBlank @Pattern(regexp = PASSWORD_REGEX, message = PASSWORD_MESSAGE) String newPassword) {
    }

    public record CurrentUserDto(String id, String username, String displayName, String email,
                                 boolean emailVerified, List<String> roles, boolean onboarded, SettingsDto settings) {
    }

    public record AuthResponse(String accessToken, long expiresIn, CurrentUserDto user) {
    }
}