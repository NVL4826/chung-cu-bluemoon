package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record VehicleFeeRequest(
        @NotNull(message = "Vehicle ID is required") Integer vehicleId,
        @NotBlank(message = "Month year is required") String monthYear,
        @NotBlank(message = "Ticket type is required") String ticketType,
        String day) {
}
