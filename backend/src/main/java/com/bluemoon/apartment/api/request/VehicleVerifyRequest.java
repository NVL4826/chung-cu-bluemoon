package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record VehicleVerifyRequest(
        @NotNull(message = "Approved flag is required") Boolean approved,
        @Size(max = 500, message = "Reason must not exceed 500 characters") String reason) {
}
