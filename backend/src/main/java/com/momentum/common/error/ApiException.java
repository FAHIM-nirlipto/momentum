package com.momentum.common.error;

import java.util.Map;

/**
 * Business exception whose message is user-safe and is returned verbatim in the error envelope.
 * Never put internal details (SQL, paths, stack info) into the message.
 */
public class ApiException extends RuntimeException {

    private final ErrorCode code;
    private final transient Map<String, String> fields;

    public ApiException(ErrorCode code, String message) {
        this(code, message, null);
    }

    public ApiException(ErrorCode code, String message, Map<String, String> fields) {
        super(message == null ? code.defaultMessage() : message);
        this.code = code;
        this.fields = fields;
    }

    public ErrorCode code() {
        return code;
    }

    public Map<String, String> fields() {
        return fields;
    }

    public static ApiException notFound(String what) {
        return new ApiException(ErrorCode.NOT_FOUND, what + " not found.");
    }

    public static ApiException forbidden(String message) {
        return new ApiException(ErrorCode.FORBIDDEN, message);
    }

    public static ApiException forbidden() {
        return new ApiException(ErrorCode.FORBIDDEN, null);
    }

    public static ApiException badRequest(String message) {
        return new ApiException(ErrorCode.BAD_REQUEST, message);
    }

    public static ApiException conflict(String message) {
        return new ApiException(ErrorCode.CONFLICT, message);
    }

    public static ApiException unauthorized(String message) {
        return new ApiException(ErrorCode.UNAUTHORIZED, message);
    }

    public static ApiException validation(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, ErrorCode.VALIDATION_FAILED.defaultMessage(), Map.of(field, message));
    }
}
