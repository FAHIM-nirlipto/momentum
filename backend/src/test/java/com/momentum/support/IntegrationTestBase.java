package com.momentum.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.momentum.user.domain.Role;
import com.momentum.user.repository.UserRepository;
import jakarta.servlet.http.Cookie;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.junit.jupiter.api.AfterEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

/** Shared MockMvc base: embedded PostgreSQL (zonky) + the real Flyway migrations, one cached Spring context. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(IntegrationTestBase.ClockConfig.class)
public abstract class IntegrationTestBase {

    protected static final String API = "/api/v1";
    protected static final String PASSWORD = "Passw0rd123";

    /** One PostgreSQL server per JVM, shared by every test class (the Spring context is cached too). */
    private static final EmbeddedPostgres PG = startPostgres();

    private static EmbeddedPostgres startPostgres() {
        try {
            return EmbeddedPostgres.builder().start();
        } catch (IOException e) {
            throw new UncheckedIOException("could not start embedded PostgreSQL", e);
        }
    }

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url", () -> PG.getJdbcUrl("postgres", "postgres"));
        r.add("spring.datasource.username", () -> "postgres");
        r.add("spring.datasource.password", () -> "postgres");
    }

    @TestConfiguration
    public static class ClockConfig {
        @Bean
        @Primary
        public MutableClock testClock() {
            return new MutableClock();
        }
    }

    @Autowired
    protected MockMvc mvc;
    @Autowired
    protected ObjectMapper json;
    @Autowired
    protected UserRepository users;
    @Autowired
    protected TransactionTemplate tx;
    @Autowired
    protected MutableClock clock;

    @AfterEach
    void resetClock() {
        clock.reset();
    }

    public record TestUser(String id, String username, String token, Cookie refresh) {
        public String bearer() {
            return "Bearer " + token;
        }
    }

    protected static String uniqueName(String prefix) {
        return (prefix + ThreadLocalRandom.current().nextInt(100_000, 999_999)).toLowerCase();
    }

    protected TestUser register(String prefix) throws Exception {
        return register(prefix, "UTC");
    }

    protected TestUser register(String prefix, String timezone) throws Exception {
        String username = uniqueName(prefix);
        Map<String, Object> body = new HashMap<>(Map.of("email", username + "@example.com", "username", username,
                "displayName", "User " + username, "password", PASSWORD));
        if (timezone != null) {
            body.put("timezone", timezone);
        }
        MvcResult r = mvc.perform(post(API + "/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body))).andReturn();
        if (r.getResponse().getStatus() != 201) {
            throw new IllegalStateException("register failed: " + r.getResponse().getContentAsString());
        }
        JsonNode data = json.readTree(r.getResponse().getContentAsString()).get("data");
        return new TestUser(data.get("user").get("id").asText(), username, data.get("accessToken").asText(),
                r.getResponse().getCookie("mo_refresh"));
    }

    protected TestUser login(String login, String password) throws Exception {
        MvcResult r = mvc.perform(post(API + "/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("login", login, "password", password)))).andReturn();
        JsonNode data = json.readTree(r.getResponse().getContentAsString()).get("data");
        return new TestUser(data.get("user").get("id").asText(), data.get("user").get("username").asText(),
                data.get("accessToken").asText(), r.getResponse().getCookie("mo_refresh"));
    }

    protected TestUser registerWithRole(Role role) throws Exception {
        TestUser u = register("staff");
        tx.executeWithoutResult(s -> users.findById(u.id()).orElseThrow().getRoles().add(role));
        return login(u.username(), PASSWORD);
    }

    protected MockHttpServletRequestBuilder authed(MockHttpServletRequestBuilder b, TestUser u) {
        return u == null ? b : b.header("Authorization", u.bearer());
    }

    protected MvcResult doGet(String path, TestUser u) throws Exception {
        return mvc.perform(authed(get(path), u)).andReturn();
    }

    protected MvcResult doPost(String path, TestUser u, Object body) throws Exception {
        var b = authed(post(path), u);
        if (body != null) {
            b = b.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
        }
        return mvc.perform(b).andReturn();
    }

    protected MvcResult doPut(String path, TestUser u, Object body) throws Exception {
        return mvc.perform(authed(put(path), u).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body))).andReturn();
    }

    protected MvcResult doPatch(String path, TestUser u, Object body) throws Exception {
        return mvc.perform(authed(patch(path), u).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body))).andReturn();
    }

    protected MvcResult doDelete(String path, TestUser u) throws Exception {
        return mvc.perform(authed(delete(path), u)).andReturn();
    }

    protected JsonNode data(MvcResult r) throws Exception {
        return json.readTree(r.getResponse().getContentAsString()).get("data");
    }

    protected JsonNode body(MvcResult r) throws Exception {
        return json.readTree(r.getResponse().getContentAsString());
    }

    protected static int status(MvcResult r) {
        return r.getResponse().getStatus();
    }
}