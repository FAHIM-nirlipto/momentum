package com.momentum.security;

import com.momentum.config.AppProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.Date;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/** Issues and validates HS256 access tokens ({@code sub}=userId, {@code username}, {@code roles}). */
@Service
public class JwtService {

    private final SecretKey key;
    private final Duration ttl;
    private final String issuer;
    private final Clock clock;

    public JwtService(AppProperties props, Clock clock) {
        byte[] secret = props.getJwt().getSecret().getBytes(StandardCharsets.UTF_8);
        if (secret.length < 32) {
            throw new IllegalStateException("app.jwt.secret (JWT_SECRET) must be at least 32 bytes");
        }
        this.key = Keys.hmacShaKeyFor(secret);
        this.ttl = props.getJwt().getAccessTokenTtl();
        this.issuer = props.getJwt().getIssuer();
        this.clock = clock;
    }

    public long ttlSeconds() {
        return ttl.toSeconds();
    }

    public String issue(String userId, String username, Collection<String> roles, String sessionFamily) {
        Instant now = clock.instant();
        return Jwts.builder()
                .issuer(issuer)
                .subject(userId)
                .claim("username", username)
                .claim("roles", List.copyOf(roles))
                .claim("sid", sessionFamily)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(ttl)))
                .signWith(key, Jwts.SIG.HS256)
                .compact();
    }

    /** Returns the principal for a valid, unexpired token; empty for anything else. */
    public Optional<AuthUser> parse(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(key)
                    .requireIssuer(issuer)
                    .clock(() -> Date.from(clock.instant()))
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            Object rawRoles = claims.get("roles");
            Set<String> roles = new LinkedHashSet<>();
            if (rawRoles instanceof Collection<?> c) {
                c.forEach(r -> roles.add(String.valueOf(r)));
            }
            return Optional.of(new AuthUser(claims.getSubject(), claims.get("username", String.class), Set.copyOf(roles),
                    claims.get("sid", String.class)));
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
