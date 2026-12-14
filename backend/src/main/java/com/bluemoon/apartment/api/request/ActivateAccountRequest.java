package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotNull;

public record ActivateAccountRequest(
        @NotNull(message = "Resident ID cannot be null") Integer residentId,
        // C3 (UC019 luồng 4a): dấu hiệu BQT đã xác minh trực tiếp người đăng ký.
        Boolean identityVerified,
        // IN_PERSON (gặp trực tiếp) hoặc PHONE (gọi điện xác minh).
        String verificationMethod) {

    public ActivateAccountRequest(Integer residentId) {
        this(residentId, null, null);
    }
}
