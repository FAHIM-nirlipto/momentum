package com.momentum.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.momentum.common.error.ErrorBody;
import com.momentum.common.error.ErrorCode;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;

import java.io.IOException;

/** 401/403 responses rendered with the contract error envelope. */
public final class JsonSecurityHandlers {

    private JsonSecurityHandlers() {
    }

    public static AuthenticationEntryPoint entryPoint(ObjectMapper mapper) {
        return (request, response, ex) -> write(mapper, response, ErrorCode.UNAUTHORIZED);
    }

    public static AccessDeniedHandler accessDenied(ObjectMapper mapper) {
        return (request, response, ex) -> write(mapper, response, ErrorCode.FORBIDDEN);
    }

    public static void write(ObjectMapper mapper, HttpServletResponse response, ErrorCode code) throws IOException {
        write(mapper, response, code, null);
    }

    public static void write(ObjectMapper mapper, HttpServletResponse response, ErrorCode code, String message) throws IOException {
        response.setStatus(code.status().value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        mapper.writeValue(response.getOutputStream(), ErrorBody.of(code, message, null));
    }
}
