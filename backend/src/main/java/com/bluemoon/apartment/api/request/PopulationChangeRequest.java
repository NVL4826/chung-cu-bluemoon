package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record PopulationChangeRequest(
        @NotNull(message = "Resident ID cannot be null") Integer residentId,
        Integer householdId,
        @NotNull(message = "Change type cannot be null") ChangeType changeType,
        @NotNull(message = "Start date cannot be null") LocalDate startDate,
        LocalDate endDate,
        String reason,
        String destinationAddress,
        String sourceAddress,
        // C2: phiên bản hồ sơ cư dân mong đợi tại thời điểm ghi nhận (null = không kiểm ở tầng service).
        Integer version) {

    public PopulationChangeRequest(Integer residentId, Integer householdId, ChangeType changeType,
                                   java.time.LocalDate startDate, java.time.LocalDate endDate, String reason,
                                   String destinationAddress, String sourceAddress) {
        this(residentId, householdId, changeType, startDate, endDate, reason, destinationAddress,
                sourceAddress, null);
    }
}
