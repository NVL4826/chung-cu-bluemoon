package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.InvoiceStatus;

import java.time.LocalDateTime;
import java.util.List;

public record InvoiceResponse(
        Integer id,
        String code,
        Integer feeBatchId,
        Integer householdId,
        String householdCode,
        InvoiceStatus status,
        Double totalAmount,
        double paidAmount,
        double remainingAmount,
        List<FeeCollectionResponse> items,
        List<PaymentResponse> payments,
        String cancelledReason,
        String cancelledBy,
        LocalDateTime cancelledAt,
        LocalDateTime createdAt) {
}
