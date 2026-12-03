package com.momentum.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Typed view of the {@code app.*} configuration tree. */
@Getter
@Setter
@ConfigurationProperties(prefix = "app")
public class AppProperties {

    /** Product name shown in API docs, exports and notifications (white-label: also VITE_APP_NAME in the frontend). */
    private String name = "MOMENTUM";
    private Jwt jwt = new Jwt();
    private Refresh refresh = new Refresh();
    private boolean cookieSecure;
    private String frontendUrl = "http://localhost:5181";
    private Cors cors = new Cors();
    private RateLimit rateLimit = new RateLimit();
    private Push push = new Push();
    private Scheduler scheduler = new Scheduler();
    private Seed seed = new Seed();
    private Ai ai = new Ai();

    @Getter
    @Setter
    public static class Jwt {
        private String secret = "";
        private Duration accessTokenTtl = Duration.ofMinutes(15);
        private String issuer = "momentum";
    }

    @Getter
    @Setter
    public static class Refresh {
        private Duration ttl = Duration.ofDays(30);
        private String cookieName = "mo_refresh";
        private String cookiePath = "/api/v1/auth";
    }

    @Getter
    @Setter
    public static class Cors {
        private List<String> allowedOrigins = new ArrayList<>(List.of("http://localhost:5181"));
        /** The browser extension calls the API with a bearer token from its own chrome-extension:// origin. */
        private List<String> allowedOriginPatterns = new ArrayList<>(List.of("chrome-extension://*"));
    }

    @Getter
    @Setter
    public static class RateLimit {
        private boolean enabled = true;
        private Map<String, Integer> limits = new HashMap<>();
    }

    /** Web Push (VAPID). Leave the keys empty to disable push delivery; in-app notifications keep working. */
    @Getter
    @Setter
    public static class Push {
        private String vapidPublicKey = "";
        private String vapidPrivateKey = "";
        private String subject = "mailto:admin@momentum.local";

        public boolean isConfigured() {
            return vapidPublicKey != null && !vapidPublicKey.isBlank() && vapidPrivateKey != null && !vapidPrivateKey.isBlank();
        }
    }

    @Getter
    @Setter
    public static class Scheduler {
        private boolean enabled = true;
        private long reminderIntervalMs = 60_000;
    }

    @Getter
    @Setter
    public static class Seed {
        private boolean enabled;
    }

    @Getter
    @Setter
    public static class Ai {
        /** OFF (rules-based coach only), OLLAMA or OPENAI_COMPATIBLE. The rules coach is always the fallback. */
        private String provider = "OFF";
        private String baseUrl = "http://localhost:11434";
        private String model = "llama3.1:8b";
        private String apiKey = "";
        private int timeoutSeconds = 60;
    }
}
