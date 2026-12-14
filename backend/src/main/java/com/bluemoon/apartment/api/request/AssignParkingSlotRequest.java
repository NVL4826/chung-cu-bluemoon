package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotNull;

public record AssignParkingSlotRequest(@NotNull(message = "Parking slot ID cannot be null") Integer slotId) {
}
