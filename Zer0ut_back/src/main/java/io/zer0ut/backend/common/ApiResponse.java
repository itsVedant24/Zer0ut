package io.zer0ut.backend.common;

import java.time.Instant;

public record ApiResponse<T>(
        boolean success,
        T data,
        ErrorPayload error,
        Instant timestamp
) {
    public static <T> ApiResponse<T> ok(T data) {
        return new ApiResponse<>(true, data, null, Instant.now());
    }

    public static <T> ApiResponse<T> fail(ErrorCode code, String message, Object details) {
        return new ApiResponse<>(false, null, new ErrorPayload(code.name(), message, details), Instant.now());
    }

    public record ErrorPayload(String code, String message, Object details) {}
}
