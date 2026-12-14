package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.List;

public record FeeBatchResponse(
        Integer id,
        String name,
        String description,
        YearMonth period,
        LocalDate dueDate,
        FeeBatchStatus status,
        List<FeeBatchTypeResponse> types,
        Integer replacesBatchId,
        Integer replacedByBatchId,
        Double totalAmount,
        Double paidAmount,
        Double unpaidAmount,
        long householdCount,
        LocalDateTime issuedAt,
        LocalDateTime closedAt,
        LocalDateTime createdAt) {
}
