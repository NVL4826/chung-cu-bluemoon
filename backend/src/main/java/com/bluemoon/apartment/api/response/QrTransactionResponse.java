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
        LocalDateTime createdAt,
        // HD-01 (UC042 bước 4): nội dung mã QR để cư dân quét (chỉ khi đang chờ kết quả).
        String qrPayload) {

    public QrTransactionResponse(Integer id, Integer invoiceId, Integer donationId, Long amountVnd,
                                   QrTransactionStatus status, java.time.LocalDateTime expiresAt,
                                   String gatewayTxCode, Integer paymentRecordId, java.time.LocalDateTime createdAt) {
        this(id, invoiceId, donationId, amountVnd, status, expiresAt, gatewayTxCode, paymentRecordId, createdAt, null);
    }
}
