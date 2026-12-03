package com.momentum.common.error;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.Map;

/** Error envelope: {@code { "error": { code, message, fields? } }}. */
public record ErrorBody(Detail error) {

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Detail(String code, String message, Map<String, String> fields) {
    }

    public static ErrorBody of(ErrorCode code, String message, Map<String, String> fields) {
        return new ErrorBody(new Detail(code.name(), message == null ? code.defaultMessage() : message,
                fields == null || fields.isEmpty() ? null : fields));
    }
}
