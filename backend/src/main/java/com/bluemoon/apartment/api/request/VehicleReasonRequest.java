package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.Size;

public record VehicleReasonRequest(
        @Size(max = 500, message = "Reason must not exceed 500 characters") String reason) {
}
