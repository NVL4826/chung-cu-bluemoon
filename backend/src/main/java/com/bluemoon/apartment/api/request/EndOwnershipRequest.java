package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record EndOwnershipRequest(
        LocalDate endDate,
        @NotBlank(message = "End reason cannot be empty") @Size(max = 500, message = "End reason must not exceed 500 characters") String reason,
        // C2: phiên bản chủ sở hữu mong đợi (null = không kiểm ở tầng service).
        Integer version) {

    public EndOwnershipRequest(LocalDate endDate, String reason) {
        this(endDate, reason, null);
    }
}
