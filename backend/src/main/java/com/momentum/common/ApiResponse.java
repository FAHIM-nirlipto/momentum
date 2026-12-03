package com.momentum.common;

/** Success envelope: {@code { "data": ... }}. */
public record ApiResponse<T>(T data) {

    public static <T> ApiResponse<T> of(T data) {
        return new ApiResponse<>(data);
    }
}
