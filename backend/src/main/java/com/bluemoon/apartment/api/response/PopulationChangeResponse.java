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
        LocalDateTime createdAt,
        // UC002 lịch sử biến động: số căn hộ gắn với biến động, người ghi nhận, ngày kết thúc dự kiến (tạm trú/tạm vắng).
        String apartmentNumber,
        String createdBy,
        LocalDate expectedEndDate) {

    public PopulationChangeResponse(Integer id, Integer residentId, String residentName, Integer householdId,
                                    String householdCode, ChangeType changeType, LocalDate startDate,
                                    LocalDate endDate, String reason, String destinationAddress,
                                    String sourceAddress, Boolean isApproved, LocalDateTime createdAt) {
        this(id, residentId, residentName, householdId, householdCode, changeType, startDate, endDate, reason,
                destinationAddress, sourceAddress, isApproved, createdAt, null, null, null);
    }
}
