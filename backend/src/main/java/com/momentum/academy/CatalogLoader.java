package com.momentum.academy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.momentum.common.Db;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;

/**
 * Loads the curated roadmap templates from {@code classpath:academy/*.json} into SKILL_TRACKS at startup. Idempotent:
 * a track is only rewritten when its checksum changed. Invalid files are skipped with a warning (never half-loaded).
 */
@Slf4j
@Component
@org.springframework.core.annotation.Order(10)
public class CatalogLoader implements ApplicationRunner {

    static final Set<String> CATEGORIES = Set.of("PROGRAMMING", "DATA", "SECURITY", "CLOUD", "PROFESSIONAL", "LANGUAGE", "MATH");
    static final Set<String> ITEM_KINDS = Set.of("LESSON", "EXERCISE", "PROJECT", "PRACTICE", "READING");

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final Clock clock;

    public CatalogLoader(JdbcTemplate jdbc, ObjectMapper mapper, Clock clock) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.clock = clock;
    }

    @Override
    public void run(ApplicationArguments args) throws IOException {
        Resource[] files = new PathMatchingResourcePatternResolver().getResources("classpath*:academy/*.json");
        int loaded = 0;
        for (Resource f : files) {
            try (InputStream in = f.getInputStream()) {
                byte[] bytes = in.readAllBytes();
                JsonNode t = mapper.readTree(bytes);
                List<String> problems = validate(t);
                if (!problems.isEmpty()) {
                    log.warn("Academy track {} skipped: {}", f.getFilename(), problems);
                    continue;
                }
                String checksum = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
                String code = t.get("code").asText();
                if (Db.count(jdbc, "SELECT count(*) FROM skill_tracks WHERE code = ? AND checksum = ?", code, checksum) > 0) {
                    continue;
                }
                Db.update(jdbc, """
                        INSERT INTO skill_tracks (code, title, summary, category, prerequisites, est_hours, content, checksum, updated_at)
                        VALUES (?,?,?,?,?,?,?::jsonb,?,?) ON CONFLICT (code) DO UPDATE SET title = EXCLUDED.title, summary = EXCLUDED.summary,
                            category = EXCLUDED.category, prerequisites = EXCLUDED.prerequisites, est_hours = EXCLUDED.est_hours,
                            content = EXCLUDED.content, checksum = EXCLUDED.checksum, updated_at = EXCLUDED.updated_at""",
                        code, t.get("title").asText(), t.get("summary").asText(), t.get("category").asText(),
                        t.path("prerequisites").asText(null), t.get("estHours").asInt(), new String(bytes, StandardCharsets.UTF_8),
                        checksum, clock.instant());
                loaded++;
            } catch (Exception e) {
                log.warn("Academy track {} could not be loaded: {}", f.getFilename(), e.getMessage());
            }
        }
        log.info("Academy catalog: {} file(s) found, {} track(s) (re)loaded", files.length, loaded);
    }

    static List<String> validate(JsonNode t) {
        java.util.ArrayList<String> p = new java.util.ArrayList<>();
        if (!t.path("code").asText("").matches("[a-z0-9-]{2,40}")) {
            p.add("code");
        }
        if (t.path("title").asText("").isBlank() || t.path("title").asText().length() > 80) {
            p.add("title");
        }
        if (t.path("summary").asText("").isBlank() || t.path("summary").asText().length() > 500) {
            p.add("summary");
        }
        if (!CATEGORIES.contains(t.path("category").asText())) {
            p.add("category");
        }
        int hours = t.path("estHours").asInt(-1);
        if (hours < 1 || hours > 2000) {
            p.add("estHours");
        }
        JsonNode modules = t.path("modules");
        if (!modules.isArray() || modules.isEmpty() || modules.size() > 20) {
            p.add("modules");
            return p;
        }
        for (JsonNode m : modules) {
            if (m.path("title").asText("").isBlank() || m.path("title").asText().length() > 120) {
                p.add("module.title");
            }
            int level = m.path("level").asInt(0);
            if (level < 1 || level > 4) {
                p.add("module.level");
            }
            if (!m.path("items").isArray() || m.path("items").isEmpty()) {
                p.add("module.items");
                continue;
            }
            for (JsonNode i : m.path("items")) {
                if (!ITEM_KINDS.contains(i.path("kind").asText())) {
                    p.add("item.kind");
                }
                if (i.path("title").asText("").isBlank() || i.path("title").asText().length() > 160) {
                    p.add("item.title");
                }
                String url = i.path("resourceUrl").asText(null);
                if (url != null && !url.startsWith("https://")) {
                    p.add("item.resourceUrl");
                }
            }
        }
        return p;
    }
}
