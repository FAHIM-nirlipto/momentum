package com.momentum.admin;

import com.momentum.coach.AiGateway;
import com.momentum.common.ApiResponse;
import com.momentum.common.Db;
import com.momentum.config.AppProperties;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/** Public, non-personal status: app name, whether an AI provider is configured, whether web push is configured. */
@RestController
@RequestMapping("/api/v1/system")
public class SystemController {

    private final JdbcTemplate jdbc;
    private final AiGateway ai;
    private final AppProperties props;

    public SystemController(JdbcTemplate jdbc, AiGateway ai, AppProperties props) {
        this.jdbc = jdbc;
        this.ai = ai;
        this.props = props;
    }

    @GetMapping("/status")
    public ApiResponse<Map<String, Object>> status() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("name", props.getName());
        out.put("ai", Map.of("configured", ai.configured(), "provider", ai.status().get("provider")));
        out.put("webPush", props.getPush().isConfigured());
        out.put("tracks", Db.count(jdbc, "SELECT count(*) FROM skill_tracks"));
        return ApiResponse.of(out);
    }
}
