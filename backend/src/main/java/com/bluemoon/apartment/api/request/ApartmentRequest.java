package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record ApartmentRequest(
        @NotBlank(message = "Apartment number cannot be empty") String apartmentNumber,
        @Min(value = 1, message = "Floor must be at least 1") Integer floor,
        String type,
        @NotNull(message = "Area cannot be null") @Positive(message = "Area must be positive")
        @Max(value = 1000, message = "Area must not exceed 1000 m2") Double areaM2) {
}
