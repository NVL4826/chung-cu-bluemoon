package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.OwnerType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record OwnershipRequest(
        @NotNull(message = "Owner type cannot be null") OwnerType ownerType,
        @NotBlank(message = "Owner name cannot be empty") String name,
        String phoneNumber,
        String email,
        @NotNull(message = "Start date cannot be null") LocalDate startDate) {
}
