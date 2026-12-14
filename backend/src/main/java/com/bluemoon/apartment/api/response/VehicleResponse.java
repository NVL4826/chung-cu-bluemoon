package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.VehicleType;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record VehicleResponse(
        Integer id,
        Integer householdId,
        String licensePlate,
        VehicleType type,
        LocalDate registeredDate,
        Boolean isActive,
        String createdBy,
        LocalDateTime createdAt,
        com.bluemoon.apartment.domain.vocabulary.VehicleStatus status,
        String statusReason,
        Integer parkingSlotId,
        String parkingSlotCode) {
}
