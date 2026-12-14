package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotNull;

/** UC008 luồng 4b: đổi chủ hộ sang một cư dân đang thuộc hộ. */
public record ChangeHeadRequest(
        @NotNull(message = "Resident ID cannot be null") Integer residentId,
        // C2: phiên bản hộ mong đợi (null = không kiểm ở tầng service).
        Integer version) {

    public ChangeHeadRequest(Integer residentId) {
        this(residentId, null);
    }
}
