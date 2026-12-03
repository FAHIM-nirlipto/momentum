package com.momentum.security;

import java.security.Principal;
import java.util.Set;

/**
 * Authenticated principal for HTTP and STOMP. {@link #getName()} returns the user id so that
 * {@code SimpMessagingTemplate.convertAndSendToUser(userId, ...)} routes to the user's sessions.
 * {@code sessionFamily} is the refresh-token family the access token was issued for (JWT claim {@code sid}).
 */
public record AuthUser(String id, String username, Set<String> roles, String sessionFamily) implements Principal {

    @Override
    public String getName() {
        return id;
    }

    public boolean isAdmin() {
        return roles != null && (roles.contains("ADMIN") || roles.contains("SUPER_ADMIN"));
    }

    /** Platform moderators and admins can review reports and act on content. */
    public boolean isModerator() {
        return isAdmin() || (roles != null && roles.contains("MODERATOR"));
    }
}
