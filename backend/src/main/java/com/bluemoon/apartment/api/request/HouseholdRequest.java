package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record HouseholdRequest(
        String householdCode,
        @NotBlank(message = "Apartment number cannot be empty") String apartmentNumber,
        @NotNull(message = "Area cannot be null") @Positive(message = "Area must be positive") Double areaM2,
        @NotBlank(message = "Address cannot be empty") String address,
        @NotBlank(message = "Owner name cannot be empty") String ownerName,
        @NotBlank(message = "Phone number cannot be empty") String phoneNumber) {
}
