package com.bluemoon.apartment.api.response;

import java.time.LocalDateTime;

public record ParkingSlotResponse(
        Integer id,
        String code,
        String area,
        String description,
        Boolean stopped,
        Boolean occupied,
        Integer currentVehicleId,
        LocalDateTime createdAt) {
}
