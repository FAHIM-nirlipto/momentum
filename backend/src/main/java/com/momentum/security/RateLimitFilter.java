package com.momentum.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.momentum.common.error.ErrorCode;
import com.momentum.config.AppProperties;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;

/**
 * Per-IP, per-route in-memory token buckets (limits per minute from {@code app.rate-limit.limits}).
 * Single-node only; behind a load balancer use a shared store (see PRIVACY_AND_SECURITY.md).
 */
public class RateLimitFilter extends OncePerRequestFilter {

    private static final Map<String, String> ROUTES = Map.of(
            "/api/v1/auth/login", "login",
            "/api/v1/auth/register", "register",
            "/api/v1/auth/forgot-password", "forgot-password",
            "/api/v1/auth/refresh", "refresh",
            "/api/v1/coach/chat", "coach-chat");

    private final AppProperties props;
    private final RateLimiter limiter;
    private final ObjectMapper mapper;

    public RateLimitFilter(AppProperties props, RateLimiter limiter, ObjectMapper mapper) {
        this.props = props;
        this.limiter = limiter;
        this.mapper = mapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (props.getRateLimit().isEnabled() && "POST".equalsIgnoreCase(request.getMethod())) {
            String route = ROUTES.get(request.getRequestURI());
            Integer perMinute = route == null ? null : props.getRateLimit().getLimits().get(route);
            if (perMinute != null && perMinute > 0
                    && !limiter.tryAcquire(route + "|" + request.getRemoteAddr(), perMinute)) {
                response.setHeader("Retry-After", "60");
                JsonSecurityHandlers.write(mapper, response, ErrorCode.RATE_LIMITED);
                return;
            }
        }
        chain.doFilter(request, response);
    }
}
