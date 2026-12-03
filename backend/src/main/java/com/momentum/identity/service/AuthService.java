package com.momentum.identity.service;

import com.momentum.common.Ids;
import com.momentum.common.audit.AuditService;
import com.momentum.common.error.ApiException;
import com.momentum.common.error.ErrorCode;
import com.momentum.config.AppProperties;
import com.momentum.identity.api.AuthDtos.AuthResponse;
import com.momentum.identity.api.AuthDtos.CurrentUserDto;
import com.momentum.identity.api.AuthDtos.RegisterRequest;
import com.momentum.identity.domain.AccountToken;
import com.momentum.identity.domain.UserSession;
import com.momentum.identity.repository.AccountTokenRepository;
import com.momentum.identity.repository.UserSessionRepository;
import com.momentum.security.JwtService;
import com.momentum.user.domain.User;
import com.momentum.user.repository.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Registration, login, refresh-token rotation with reuse detection, logout, password reset/change and
 * email verification. Email delivery is not wired yet: in the dev profile the links are written to the log.
 */
@Slf4j
@Service
public class AuthService {

    /** Dummy hash so unknown-user logins take as long as wrong-password logins. */
    private static final String DUMMY_HASH = "$2a$12$C6UzMDM.H6dfI/f/IKcEeO5V2GW5kq4E2kFvZB1rTXo1Kq2pX1D1e";

    public record AuthResult(AuthResponse response, String refreshToken) {
    }

    public record ClientInfo(String userAgent, String ip) {
    }

    private final UserRepository users;
    private final UserSessionRepository sessions;
    private final AccountTokenRepository tokens;
    private final UserProvisioningService provisioning;
    private final CurrentUserMapper currentUserMapper;
    private final JwtService jwt;
    private final PasswordEncoder encoder;
    private final AuditService audit;
    private final AppProperties props;
    private final TransactionTemplate tx;
    private final Environment env;
    private final Clock clock;

    public AuthService(UserRepository users, UserSessionRepository sessions, AccountTokenRepository tokens,
                       UserProvisioningService provisioning, CurrentUserMapper currentUserMapper, JwtService jwt,
                       PasswordEncoder encoder, AuditService audit, AppProperties props, TransactionTemplate tx,
                       Environment env, Clock clock) {
        this.users = users;
        this.sessions = sessions;
        this.tokens = tokens;
        this.provisioning = provisioning;
        this.currentUserMapper = currentUserMapper;
        this.jwt = jwt;
        this.encoder = encoder;
        this.audit = audit;
        this.props = props;
        this.tx = tx;
        this.env = env;
        this.clock = clock;
    }

    @Transactional
    public AuthResult register(RegisterRequest req, ClientInfo client) {
        User u = provisioning.create(req.email(), req.username(), req.displayName(), req.password(), req.timezone(), Set.of());
        u.setLastLoginAt(clock.instant());
        audit.record(u.getId(), "REGISTER", "USER", u.getId(), null);
        issueOneTimeToken(u, AccountToken.EMAIL_VERIFY, Duration.ofDays(2), "/verify-email");
        return issue(u, Ids.newId(), client);
    }

    @Transactional
    public AuthResult login(String login, String password, ClientInfo client) {
        String key = login.trim().toLowerCase(Locale.ROOT);
        Optional<User> found = key.contains("@") ? users.findByEmailNormalized(key) : users.findByUsername(key);
        if (found.isEmpty()) {
            encoder.matches(password, DUMMY_HASH);
            throw ApiException.unauthorized("Incorrect username/email or password.");
        }
        User u = found.get();
        if (!encoder.matches(password, u.getPasswordHash())) {
            audit.record(u.getId(), "LOGIN_FAILED", "USER", u.getId(), null);
            throw ApiException.unauthorized("Incorrect username/email or password.");
        }
        if (!u.isActive()) {
            audit.record(u.getId(), "LOGIN_BLOCKED", "USER", u.getId(), u.getStatus().name());
            throw ApiException.forbidden(switch (u.getStatus()) {
                case SUSPENDED -> "This account is suspended.";
                case DEACTIVATED -> "This account was deactivated.";
                default -> "This account cannot sign in.";
            });
        }
        u.setLastLoginAt(clock.instant());
        audit.record(u.getId(), "LOGIN", "USER", u.getId(), null);
        return issue(u, Ids.newId(), client);
    }

    /**
     * Rotates the refresh token. A revoked (already rotated) token presented again means it was stolen or replayed:
     * the whole family is revoked (and committed) and 401 is returned.
     */
    public AuthResult refresh(String refreshToken, ClientInfo client) {
        if (refreshToken == null || refreshToken.isBlank()) {
            throw ApiException.unauthorized("Session expired. Please sign in again.");
        }
        String hash = TokenHasher.sha256(refreshToken);
        RefreshOutcome outcome = tx.execute(s -> {
            UserSession session = sessions.findByTokenHash(hash).orElse(null);
            if (session == null) {
                return new RefreshOutcome(null, "unknown");
            }
            Instant now = clock.instant();
            if (session.isRevoked() && isRotationRace(session, now)) {
                // The browser navigated away while the previous refresh was in flight, so it never stored the new
                // cookie. Within a short grace window - and only while the replacement token is still unused - this is
                // a benign race: retire the unused replacement and rotate again instead of logging the user out.
                UserSession unused = sessions.findById(session.getReplacedById()).orElseThrow();
                unused.setRevoked(true);
                unused.setRevokedReason("ROTATION_RACE");
                User u = users.findById(session.getUserId()).orElse(null);
                if (u != null && u.isActive()) {
                    AuthResult result = issue(u, session.getFamilyId(), client);
                    session.setReplacedById(sessions.findByTokenHash(TokenHasher.sha256(result.refreshToken())).orElseThrow().getId());
                    session.setLastUsedAt(now);
                    return new RefreshOutcome(result, null);
                }
            }
            if (session.isRevoked()) {
                int n = sessions.revokeFamily(session.getFamilyId(), "REUSE_DETECTED");
                log.warn("Refresh token reuse detected for user {} ({} sessions revoked)", session.getUserId(), n);
                return new RefreshOutcome(null, "reuse:" + session.getUserId());
            }
            if (session.getExpiresAt().isBefore(now)) {
                session.setRevoked(true);
                session.setRevokedReason("EXPIRED");
                return new RefreshOutcome(null, "expired");
            }
            User u = users.findById(session.getUserId()).orElse(null);
            if (u == null || !u.isActive()) {
                sessions.revokeFamily(session.getFamilyId(), "INACTIVE");
                return new RefreshOutcome(null, "inactive");
            }
            AuthResult result = issue(u, session.getFamilyId(), client);
            UserSession fresh = sessions.findByTokenHash(TokenHasher.sha256(result.refreshToken())).orElseThrow();
            session.setRevoked(true);
            session.setRevokedReason("ROTATED");
            session.setReplacedById(fresh.getId());
            session.setLastUsedAt(now);
            return new RefreshOutcome(result, null);
        });
        if (outcome == null || outcome.result() == null) {
            String reason = outcome == null ? "unknown" : outcome.reason();
            if (reason.startsWith("reuse:")) {
                String uid = reason.substring(6);
                tx.executeWithoutResult(s -> audit.record(uid, "REFRESH_TOKEN_REUSE", "USER", uid, "session family revoked"));
            }
            throw ApiException.unauthorized("Session expired. Please sign in again.");
        }
        return outcome.result();
    }

    private record RefreshOutcome(AuthResult result, String reason) {
    }

    /** Seconds after a rotation during which re-presenting the just-rotated token counts as a navigation race. */
    static final long ROTATION_GRACE_SECONDS = 20;

    private boolean isRotationRace(UserSession session, Instant now) {
        if (!"ROTATED".equals(session.getRevokedReason()) || session.getReplacedById() == null || session.getLastUsedAt() == null
                || session.getLastUsedAt().plusSeconds(ROTATION_GRACE_SECONDS).isBefore(now)) {
            return false;
        }
        return sessions.findById(session.getReplacedById())
                .map(r -> !r.isRevoked() && r.getLastUsedAt() != null && !r.getLastUsedAt().isAfter(r.getCreatedAt()))
                .orElse(false);
    }

    @Transactional
    public void logout(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) {
            return;
        }
        sessions.findByTokenHash(TokenHasher.sha256(refreshToken)).ifPresent(s -> {
            sessions.revokeFamily(s.getFamilyId(), "LOGOUT");
            audit.record(s.getUserId(), "LOGOUT", "USER", s.getUserId(), null);
        });
    }

    @Transactional(readOnly = true)
    public CurrentUserDto me(String userId) {
        return currentUserMapper.toDto(users.findById(userId).orElseThrow(() -> ApiException.unauthorized(null)));
    }

    /** Always succeeds (no account enumeration). */
    @Transactional
    public void forgotPassword(String email) {
        users.findByEmailNormalized(UserProvisioningService.normalizeEmail(email)).filter(User::isActive).ifPresent(u -> {
            issueOneTimeToken(u, AccountToken.PASSWORD_RESET, Duration.ofMinutes(30), "/reset-password");
            audit.record(u.getId(), "PASSWORD_RESET_REQUESTED", "USER", u.getId(), null);
        });
    }

    @Transactional
    public void resetPassword(String token, String newPassword) {
        AccountToken t = validToken(token, AccountToken.PASSWORD_RESET)
                .orElseThrow(() -> ApiException.badRequest("This reset link is invalid or has expired."));
        User u = users.findById(t.getUserId()).orElseThrow(() -> ApiException.badRequest("This reset link is invalid or has expired."));
        u.setPasswordHash(encoder.encode(newPassword));
        u.setUpdatedAt(clock.instant());
        t.setUsedAt(clock.instant());
        sessions.revokeAllForUser(u.getId(), "PASSWORD_RESET");
        audit.record(u.getId(), "PASSWORD_RESET", "USER", u.getId(), null);
    }

    @Transactional
    public void verifyEmail(String token) {
        AccountToken t = validToken(token, AccountToken.EMAIL_VERIFY)
                .orElseThrow(() -> ApiException.badRequest("This verification link is invalid or has expired."));
        users.findById(t.getUserId()).ifPresent(u -> {
            u.setEmailVerified(true);
            u.setUpdatedAt(clock.instant());
        });
        t.setUsedAt(clock.instant());
    }

    @Transactional
    public void resendVerification(String userId) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.unauthorized(null));
        if (!u.isEmailVerified()) {
            issueOneTimeToken(u, AccountToken.EMAIL_VERIFY, Duration.ofDays(2), "/verify-email");
        }
    }

    /** Changes the password and revokes every other session (the caller's refresh family is kept). */
    @Transactional
    public void changePassword(String userId, String currentPassword, String newPassword, String currentSessionFamily) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.unauthorized(null));
        if (!encoder.matches(currentPassword, u.getPasswordHash())) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Current password is incorrect.",
                    Map.of("currentPassword", "is incorrect"));
        }
        u.setPasswordHash(encoder.encode(newPassword));
        u.setUpdatedAt(clock.instant());
        sessions.revokeOthers(userId, currentSessionFamily == null ? "-" : currentSessionFamily, "PASSWORD_CHANGED");
        audit.record(userId, "PASSWORD_CHANGED", "USER", userId, null);
    }

    private Optional<AccountToken> validToken(String token, String purpose) {
        return tokens.findByTokenHashAndPurpose(TokenHasher.sha256(token), purpose)
                .filter(x -> x.getUsedAt() == null && x.getExpiresAt().isAfter(clock.instant()));
    }

    private void issueOneTimeToken(User u, String purpose, Duration ttl, String path) {
        String token = TokenHasher.newToken();
        AccountToken t = new AccountToken();
        t.setUserId(u.getId());
        t.setPurpose(purpose);
        t.setTokenHash(TokenHasher.sha256(token));
        t.setCreatedAt(clock.instant());
        t.setExpiresAt(clock.instant().plus(ttl));
        tokens.save(t);
        if (env.acceptsProfiles(Profiles.of("dev"))) {
            log.info("DEV {} link for {}: {}{}?token={}", purpose, u.getUsername(), props.getFrontendUrl(), path, token);
        } else {
            log.info("{} token issued for user {} (email delivery is not configured)", purpose, u.getId());
        }
    }

    private AuthResult issue(User u, String familyId, ClientInfo client) {
        String refresh = TokenHasher.newToken();
        Instant now = clock.instant();
        UserSession s = new UserSession();
        s.setUserId(u.getId());
        s.setFamilyId(familyId);
        s.setTokenHash(TokenHasher.sha256(refresh));
        s.setCreatedAt(now);
        s.setLastUsedAt(now);
        s.setExpiresAt(now.plus(props.getRefresh().getTtl()));
        if (client != null) {
            s.setUserAgent(truncate(client.userAgent(), 255));
            s.setIpAddress(truncate(client.ip(), 64));
        }
        sessions.save(s);
        String access = jwt.issue(u.getId(), u.getUsername(), u.getRoles().stream().map(Enum::name).sorted().toList(), familyId);
        return new AuthResult(new AuthResponse(access, jwt.ttlSeconds(), currentUserMapper.toDto(u)), refresh);
    }

    private static String truncate(String s, int max) {
        return s == null ? null : (s.length() > max ? s.substring(0, max) : s);
    }
}