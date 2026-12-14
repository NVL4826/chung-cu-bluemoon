package com.bluemoon.apartment.api.response;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;

public record FeeCollectionResponse(
        Integer id,
        Integer householdId,
        String householdCode,
        String apartmentNumber,
        Integer feeTypeId,
        String feeTypeName,
        YearMonth yearMonth,
        Double amount,
        Boolean isPaid,
        LocalDate paidDate,
        String paidBy,
        String collectedBy,
        String createdBy,
        LocalDateTime createdAt,
        Integer feeBatchId,
        Boolean voided,
        Boolean replaced,
        LocalDate dueDate,
        String snapshotApartmentNumber,
        String snapshotHeadName,
        String basisDescription,
        String feeBatchName) {
}
