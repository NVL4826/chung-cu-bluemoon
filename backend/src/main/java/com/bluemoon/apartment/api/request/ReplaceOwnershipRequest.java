package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.OwnerType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record ReplaceOwnershipRequest(
        @NotNull(message = "Owner type cannot be null") OwnerType ownerType,
        @NotBlank(message = "Owner name cannot be empty") String name,
        String phoneNumber,
        String email,
        @NotNull(message = "Start date cannot be null") LocalDate startDate,
        @NotBlank(message = "End reason cannot be empty") @Size(max = 500, message = "End reason must not exceed 500 characters") String reason,
        // C2: phiên bản chủ sở hữu cũ mong đợi (null = không kiểm ở tầng service).
        Integer version) {

    public ReplaceOwnershipRequest(OwnerType ownerType, String name, String phoneNumber, String email,
                                   LocalDate startDate, String reason) {
        this(ownerType, name, phoneNumber, email, startDate, reason, null);
    }
}
