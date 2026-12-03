package com.momentum.security;

import com.momentum.identity.service.TokenHasher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Authenticates the browser extension with a personal access token ({@code X-Momentum-Token}). The token works ONLY
 * for the extension endpoints below - it can never read goals, journals or anything else.
 */
public class ExtensionTokenFilter extends OncePerRequestFilter {

    public static final String HEADER = "X-Momentum-Token";
    static final Set<String> ALLOWED = Set.of("/api/v1/extension/config", "/api/v1/extension/usage",
            "/api/v1/extension/distractions", "/api/v1/extension/overrides");

    private final JdbcTemplate jdbc;
    private final Clock clock;

    public ExtensionTokenFilter(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String token = request.getHeader(HEADER);
        if (token != null && !token.isBlank() && ALLOWED.contains(request.getRequestURI())
                && SecurityContextHolder.getContext().getAuthentication() == null) {
            List<Map<String, Object>> rows = jdbc.queryForList("""
                    SELECT t.id, u.id AS user_id, u.username FROM api_tokens t JOIN users u ON u.id = t.user_id
                    WHERE t.token_hash = ? AND t.revoked_at IS NULL AND u.account_status = 'ACTIVE'""", TokenHasher.sha256(token.trim()));
            if (!rows.isEmpty()) {
                Map<String, Object> r = rows.get(0);
                jdbc.update("UPDATE api_tokens SET last_used_at = ? WHERE id = ?", Timestamp.from(clock.instant()), r.get("id"));
                AuthUser user = new AuthUser((String) r.get("user_id"), (String) r.get("username"), Set.of("EXTENSION"), null);
                SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(user, null,
                        List.of(new SimpleGrantedAuthority("ROLE_EXTENSION"))));
            }
        }
        chain.doFilter(request, response);
    }
}
