package com.momentum.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.momentum.config.AppProperties;
import com.momentum.user.repository.UserRepository;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.DelegatingRequestMatcherHeaderWriter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.security.web.header.writers.StaticHeadersWriter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.time.Clock;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private static final String API = "/api/v1";

    @Bean
    public RateLimiter rateLimiter(Clock clock) {
        return new RateLimiter(clock);
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http, JwtService jwtService, UserRepository users,
                                           AppProperties props, RateLimiter limiter, ObjectMapper mapper,
                                           org.springframework.jdbc.core.JdbcTemplate jdbc, Clock clock) throws Exception {
        http
                // Stateless bearer-token API. The only cookie is the refresh token: HttpOnly, SameSite=Strict and
                // Path-scoped to /api/v1/auth, so CSRF tokens are not needed.
                .csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(h -> h
                        .contentTypeOptions(Customizer.withDefaults())
                        .frameOptions(f -> f.deny())
                        .referrerPolicy(r -> r.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.NO_REFERRER))
                        // Sent only on HTTPS requests (Spring skips it on plain HTTP, e.g. local dev).
                        .httpStrictTransportSecurity(s -> s.includeSubDomains(true).maxAgeInSeconds(31_536_000))
                        // The API only returns JSON/files, so nothing may be loaded or framed from it. Swagger UI keeps
                        // its own defaults; the SPA's page policy is set by the web server (frontend/nginx.conf).
                        .addHeaderWriter(new DelegatingRequestMatcherHeaderWriter(req -> req.getRequestURI().startsWith(API + "/"),
                                new StaticHeadersWriter("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"))))
                .exceptionHandling(e -> e
                        .authenticationEntryPoint(JsonSecurityHandlers.entryPoint(mapper))
                        .accessDeniedHandler(JsonSecurityHandlers.accessDenied(mapper)))
                .authorizeHttpRequests(a -> a
                        .requestMatchers("/error").permitAll()
                        .requestMatchers("/actuator/health", "/actuator/health/**", "/actuator/info").permitAll()
                        .requestMatchers("/v3/api-docs", "/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .requestMatchers(HttpMethod.POST, API + "/auth/register", API + "/auth/login", API + "/auth/refresh",
                                API + "/auth/logout", API + "/auth/forgot-password", API + "/auth/reset-password",
                                API + "/auth/verify-email").permitAll()
                        // Public, non-personal reference data. Everything personal requires a token and is owner-scoped.
                        .requestMatchers(HttpMethod.GET, API + "/system/**", API + "/academy/tracks", API + "/academy/tracks/**",
                                API + "/billing/plans").permitAll()
                        .requestMatchers(API + "/admin/**").hasRole("ADMIN")
                        .anyRequest().authenticated())
                .addFilterBefore(new RateLimitFilter(props, limiter, mapper), UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(new JwtAuthenticationFilter(jwtService, users), UsernamePasswordAuthenticationFilter.class)
                .addFilterAfter(new ExtensionTokenFilter(jdbc, clock), JwtAuthenticationFilter.class);
        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(AppProperties props) {
        CorsConfiguration cfg = new CorsConfiguration();
        cfg.setAllowedOriginPatterns(java.util.stream.Stream.concat(props.getCors().getAllowedOrigins().stream(),
                props.getCors().getAllowedOriginPatterns().stream()).toList());
        cfg.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cfg.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Requested-With", ExtensionTokenFilter.HEADER));
        cfg.setExposedHeaders(List.of("Content-Range", "Accept-Ranges", "Content-Length", "Retry-After"));
        cfg.setAllowCredentials(true);
        cfg.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", cfg);
        return source;
    }

    /** Housekeeping for the in-memory rate limiter. */
    @Configuration
    static class RateLimiterHousekeeping {
        private final RateLimiter limiter;

        RateLimiterHousekeeping(RateLimiter limiter) {
            this.limiter = limiter;
        }

        @Scheduled(fixedDelay = 300_000)
        void evict() {
            limiter.evictIdle();
        }
    }
}
