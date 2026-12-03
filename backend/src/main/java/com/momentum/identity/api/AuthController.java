package com.momentum.identity.api;

import com.momentum.common.ApiResponse;
import com.momentum.common.error.ApiException;
import com.momentum.common.error.ErrorBody;
import com.momentum.config.AppProperties;
import com.momentum.identity.api.AuthDtos.AuthResponse;
import com.momentum.identity.api.AuthDtos.ChangePasswordRequest;
import com.momentum.identity.api.AuthDtos.CurrentUserDto;
import com.momentum.identity.api.AuthDtos.ForgotPasswordRequest;
import com.momentum.identity.api.AuthDtos.LoginRequest;
import com.momentum.identity.api.AuthDtos.RegisterRequest;
import com.momentum.identity.api.AuthDtos.ResetPasswordRequest;
import com.momentum.identity.api.AuthDtos.VerifyEmailRequest;
import com.momentum.identity.service.AuthService;
import com.momentum.identity.service.AuthService.AuthResult;
import com.momentum.identity.service.AuthService.ClientInfo;
import com.momentum.security.AuthUser;
import com.momentum.security.CurrentUser;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService auth;
    private final AppProperties props;

    public AuthController(AuthService auth, AppProperties props) {
        this.auth = auth;
        this.props = props;
    }

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<AuthResponse>> register(@Valid @RequestBody RegisterRequest req, HttpServletRequest http) {
        return withCookie(HttpStatus.CREATED, auth.register(req, client(http)));
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(@Valid @RequestBody LoginRequest req, HttpServletRequest http) {
        return withCookie(HttpStatus.OK, auth.login(req.login(), req.password(), client(http)));
    }

    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(HttpServletRequest http) {
        try {
            return withCookie(HttpStatus.OK, auth.refresh(cookie(http), client(http)));
        } catch (ApiException e) {
            // Clear the invalid cookie so the browser stops sending it.
            return ResponseEntity.status(e.code().status())
                    .header(HttpHeaders.SET_COOKIE, refreshCookie("", Duration.ZERO).toString())
                    .body(ErrorBody.of(e.code(), e.getMessage(), null));
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest http) {
        auth.logout(cookie(http));
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, refreshCookie("", Duration.ZERO).toString()).build();
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<Void> forgot(@Valid @RequestBody ForgotPasswordRequest req) {
        auth.forgotPassword(req.email());
        return ResponseEntity.accepted().build();
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Void> reset(@Valid @RequestBody ResetPasswordRequest req) {
        auth.resetPassword(req.token(), req.password());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/verify-email")
    public ResponseEntity<Void> verifyEmail(@Valid @RequestBody VerifyEmailRequest req) {
        auth.verifyEmail(req.token());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/resend-verification")
    public ResponseEntity<Void> resendVerification() {
        auth.resendVerification(CurrentUser.requireId());
        return ResponseEntity.accepted().build();
    }

    @PostMapping("/change-password")
    public ResponseEntity<Void> changePassword(@Valid @RequestBody ChangePasswordRequest req) {
        AuthUser me = CurrentUser.require();
        auth.changePassword(me.id(), req.currentPassword(), req.newPassword(), me.sessionFamily());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me")
    public ApiResponse<CurrentUserDto> me() {
        return ApiResponse.of(auth.me(CurrentUser.requireId()));
    }

    private ResponseEntity<ApiResponse<AuthResponse>> withCookie(HttpStatus status, AuthResult result) {
        return ResponseEntity.status(status)
                .header(HttpHeaders.SET_COOKIE, refreshCookie(result.refreshToken(), props.getRefresh().getTtl()).toString())
                .body(ApiResponse.of(result.response()));
    }

    private ResponseCookie refreshCookie(String value, Duration maxAge) {
        return ResponseCookie.from(props.getRefresh().getCookieName(), value)
                .httpOnly(true)
                .secure(props.isCookieSecure())
                .sameSite("Strict")
                .path(props.getRefresh().getCookiePath())
                .maxAge(maxAge)
                .build();
    }

    private String cookie(HttpServletRequest http) {
        if (http.getCookies() == null) {
            return null;
        }
        for (var c : http.getCookies()) {
            if (c.getName().equals(props.getRefresh().getCookieName())) {
                return c.getValue();
            }
        }
        return null;
    }

    static ClientInfo client(HttpServletRequest http) {
        return new ClientInfo(http.getHeader(HttpHeaders.USER_AGENT), http.getRemoteAddr());
    }
}