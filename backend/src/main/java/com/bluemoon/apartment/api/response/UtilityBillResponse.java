package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.UtilityType;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record UtilityBillResponse(
        Integer id,
        Integer householdId,
        String monthYear,
        UtilityType type,
        Double amount,
        Boolean isPaid,
        LocalDate paidDate,
        String paidBy,
        String collectedBy,
        String createdBy,
        LocalDateTime createdAt,
        String householdCode,
        String apartmentNumber) {
}
