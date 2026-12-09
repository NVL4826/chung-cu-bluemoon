package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record VehicleRequest(
        @NotNull(message = "Household ID is required") Integer householdId,
        @NotBlank(message = "License plate is required") String licensePlate,
        @NotNull(message = "Vehicle type is required") VehicleType type,
        LocalDate registeredDate) {
}
