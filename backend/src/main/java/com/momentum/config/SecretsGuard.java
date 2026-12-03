package com.momentum.config;

import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * Refuses to start outside the {@code dev}/{@code test} profiles when the JWT signing secret is missing, too short,
 * or still set to a dev-only default.
 */
@Slf4j
@Component
public class SecretsGuard {

    private final Environment env;
    private final AppProperties props;

    public SecretsGuard(Environment env, AppProperties props) {
        this.env = env;
        this.props = props;
    }

    @PostConstruct
    void verify() {
        boolean relaxed = env.acceptsProfiles(Profiles.of("dev", "test")) && !env.acceptsProfiles(Profiles.of("oracle", "prod"));
        String value = props.getJwt().getSecret();
        if (value == null || value.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("JWT_SECRET must be set and at least 32 bytes long");
        }
        String lower = value.toLowerCase(Locale.ROOT);
        boolean isDefault = lower.startsWith("dev-only") || lower.startsWith("test-only") || lower.contains("change-me");
        if (isDefault && !relaxed) {
            throw new IllegalStateException("JWT_SECRET is still a development default; refusing to start");
        }
        if (isDefault) {
            log.warn("JWT_SECRET is using a DEVELOPMENT default value. Never use this profile in production.");
        }
        if (!props.getPush().isConfigured()) {
            log.info("Web Push is disabled (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY not set). In-app notifications still work.");
        }
    }
}
