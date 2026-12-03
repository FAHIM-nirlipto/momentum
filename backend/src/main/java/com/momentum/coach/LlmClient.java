package com.momentum.coach;

import com.fasterxml.jackson.databind.JsonNode;
import com.momentum.config.AppProperties;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * Chat-completion adapters: Ollama ({@code /api/chat}) and any OpenAI-compatible server ({@code /v1/chat/completions},
 * e.g. OpenAI, Groq, LM Studio, vLLM, OpenRouter). Provider OFF has no client: the rules-based coach answers instead.
 * API keys come only from configuration (environment), never from code.
 */
public interface LlmClient {

    String provider();

    String model();

    /** Returns the model's reply; throws on any transport or protocol failure. */
    String chat(List<Map<String, String>> messages, double temperature);

    static LlmClient from(AppProperties.Ai cfg) {
        return switch (cfg.getProvider() == null ? "OFF" : cfg.getProvider().toUpperCase()) {
            case "OLLAMA" -> new Http("OLLAMA", cfg);
            case "OPENAI_COMPATIBLE" -> new Http("OPENAI_COMPATIBLE", cfg);
            default -> null;
        };
    }

    final class Http implements LlmClient {
        private final String provider;
        private final String model;
        private final RestClient http;

        Http(String provider, AppProperties.Ai cfg) {
            this.provider = provider;
            this.model = cfg.getModel();
            SimpleClientHttpRequestFactory f = new SimpleClientHttpRequestFactory();
            f.setConnectTimeout(Duration.ofSeconds(5));
            f.setReadTimeout(Duration.ofSeconds(cfg.getTimeoutSeconds()));
            RestClient.Builder b = RestClient.builder().baseUrl(cfg.getBaseUrl().replaceAll("/$", "")).requestFactory(f);
            if (cfg.getApiKey() != null && !cfg.getApiKey().isBlank()) {
                b.defaultHeader("Authorization", "Bearer " + cfg.getApiKey().trim());
            }
            this.http = b.build();
        }

        @Override
        public String provider() {
            return provider;
        }

        @Override
        public String model() {
            return model;
        }

        @Override
        public String chat(List<Map<String, String>> messages, double temperature) {
            JsonNode r;
            String text;
            if (provider.equals("OLLAMA")) {
                r = http.post().uri("/api/chat").body(Map.of("model", model, "messages", messages, "stream", false,
                        "options", Map.of("temperature", temperature))).retrieve().body(JsonNode.class);
                text = r == null ? null : r.path("message").path("content").asText(null);
            } else {
                r = http.post().uri("/v1/chat/completions").body(Map.of("model", model, "messages", messages, "temperature", temperature))
                        .retrieve().body(JsonNode.class);
                text = r == null ? null : r.path("choices").path(0).path("message").path("content").asText(null);
            }
            if (text == null || text.isBlank()) {
                throw new IllegalStateException("The model returned no content");
            }
            return text;
        }
    }
}
