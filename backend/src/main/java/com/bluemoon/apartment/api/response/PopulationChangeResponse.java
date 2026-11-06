package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.ChangeType;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record PopulationChangeResponse(
        Integer id,
        Integer residentId,
        String residentName,
        Integer householdId,
        String householdCode,
        ChangeType changeType,
        LocalDate startDate,
        LocalDate endDate,
        String reason,
        String destinationAddress,
        String sourceAddress,
        Boolean isApproved,
        LocalDateTime createdAt) {
}
