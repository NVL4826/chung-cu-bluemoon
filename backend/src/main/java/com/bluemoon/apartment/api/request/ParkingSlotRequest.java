package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ParkingSlotRequest(
        @NotBlank(message = "Slot code is required") @Size(max = 20, message = "Slot code must not exceed 20 characters") String code,
        @Size(max = 200, message = "Area must not exceed 200 characters") String area,
        @Size(max = 200, message = "Description must not exceed 200 characters") String description) {
}
