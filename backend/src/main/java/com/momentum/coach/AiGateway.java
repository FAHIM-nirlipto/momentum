package com.momentum.coach;

import com.momentum.config.AppProperties;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * The only door to a language model. Every call can fail (provider off, unreachable, timeout, garbage output) and
 * callers always receive {@link Optional#empty()} instead of an exception, so features fall back to deterministic
 * logic. After a failure the provider is considered down for a short cool-down to keep the app responsive.
 */
@Slf4j
@Component
public class AiGateway {

    static final long COOLDOWN_SECONDS = 120;
    static final int MAX_REPLY_CHARS = 6000;

    private final LlmClient client;
    private final Clock clock;
    private volatile Instant downUntil = Instant.EPOCH;
    private volatile String lastError;

    @Autowired
    public AiGateway(AppProperties props, Clock clock) {
        this(LlmClient.from(props.getAi()), clock);
    }

    /** Test constructor: any client (or null = OFF). */
    AiGateway(LlmClient client, Clock clock) {
        this.client = client;
        this.clock = clock;
    }

    public boolean configured() {
        return client != null;
    }

    public boolean available() {
        return client != null && clock.instant().isAfter(downUntil);
    }

    public Optional<String> chat(String system, List<Map<String, String>> history, String user, double temperature) {
        if (!available()) {
            return Optional.empty();
        }
        List<Map<String, String>> messages = new java.util.ArrayList<>();
        messages.add(Map.of("role", "system", "content", system));
        messages.addAll(history);
        messages.add(Map.of("role", "user", "content", user));
        try {
            String reply = client.chat(messages, temperature).trim();
            if (reply.isEmpty()) {
                return Optional.empty();
            }
            lastError = null;
            return Optional.of(reply.length() > MAX_REPLY_CHARS ? reply.substring(0, MAX_REPLY_CHARS) + "…" : reply);
        } catch (RuntimeException e) {
            downUntil = clock.instant().plusSeconds(COOLDOWN_SECONDS);
            lastError = e.getClass().getSimpleName();
            log.warn("AI provider {} failed ({}); falling back to the rules-based coach", client.provider(), lastError);
            return Optional.empty();
        }
    }

    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("configured", configured());
        m.put("provider", client == null ? "OFF" : client.provider());
        m.put("model", client == null ? null : client.model());
        m.put("available", available());
        m.put("lastError", lastError);
        return m;
    }

    public String provider() {
        return client == null ? null : client.provider();
    }

    public String model() {
        return client == null ? null : client.model();
    }
}
