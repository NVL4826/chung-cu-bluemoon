package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.QrTransactionStatus;

import java.time.LocalDateTime;

public record QrTransactionResponse(
        Integer id,
        Integer invoiceId,
        Integer donationId,
        Long amountVnd,
        QrTransactionStatus status,
        LocalDateTime expiresAt,
        String gatewayTxCode,
        Integer paymentRecordId,
        LocalDateTime createdAt) {
}
