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
        String sourceAddress) {
}
