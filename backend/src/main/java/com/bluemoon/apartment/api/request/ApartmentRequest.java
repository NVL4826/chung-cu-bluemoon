package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record ApartmentRequest(
        @NotBlank(message = "Apartment number cannot be empty") String apartmentNumber,
        Integer floor,
        String type,
        @NotNull(message = "Area cannot be null") @Positive(message = "Area must be positive") Double areaM2) {
}
