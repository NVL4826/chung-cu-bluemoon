package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.OwnerType;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record OwnershipResponse(
        Integer id,
        Integer apartmentId,
        OwnerType ownerType,
        String name,
        String phoneNumber,
        String email,
        LocalDate startDate,
        LocalDate endDate,
        String endReason,
        String createdBy,
        LocalDateTime createdAt) {
}
