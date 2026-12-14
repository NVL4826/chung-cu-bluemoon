package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.PaymentMethod;
import com.bluemoon.apartment.domain.vocabulary.PaymentStatus;

import java.time.LocalDateTime;
import java.util.List;

public record PaymentResponse(
        Integer id,
        Integer invoiceId,
        Integer donationId,
        PaymentMethod method,
        Long amountVnd,
        PaymentStatus status,
        String gatewayTxCode,
        List<Integer> feeCollectionIds,
        String cancelReason,
        String refundTxCode,
        String recordedBy,
        LocalDateTime recordedAt) {
}
