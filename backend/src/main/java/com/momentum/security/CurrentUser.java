package com.momentum.security;

import com.momentum.common.error.ApiException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Optional;

/** Static helpers to read the authenticated principal inside the request thread. */
public final class CurrentUser {

    private CurrentUser() {
    }

    public static Optional<AuthUser> get() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AuthUser u) {
            return Optional.of(u);
        }
        return Optional.empty();
    }

    /** Id of the caller or {@code null} when anonymous. */
    public static String idOrNull() {
        return get().map(AuthUser::id).orElse(null);
    }

    public static AuthUser require() {
        return get().orElseThrow(() -> ApiException.unauthorized("Authentication is required."));
    }

    public static String requireId() {
        return require().id();
    }
}
