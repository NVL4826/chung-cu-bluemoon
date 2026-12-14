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
        LocalDateTime createdAt,
        // UC011: "hết hiệu lực từ ngày" — ngày đầu tiên chủ cũ không còn hiệu lực (null khi đang hiệu lực).
        LocalDate effectiveEndDate,
        Integer version,
        String reason) {

    public OwnershipResponse(Integer id, Integer apartmentId, OwnerType ownerType, String name,
                             String phoneNumber, String email, LocalDate startDate, LocalDate endDate,
                             String endReason, String createdBy, LocalDateTime createdAt) {
        this(id, apartmentId, ownerType, name, phoneNumber, email, startDate, endDate, endReason, createdBy,
                createdAt, null, null, null);
    }
}
