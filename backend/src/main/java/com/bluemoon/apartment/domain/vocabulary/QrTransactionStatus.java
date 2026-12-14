package com.bluemoon.apartment.domain.vocabulary;

/** Trạng thái giao dịch QR (SRS NV04/UC042): chờ, đã ghi nhận, thất bại, hết hạn, cần xử lý, cần hoàn tiền, đã hoàn. */
public enum QrTransactionStatus {
    PENDING,
    APPLIED,
    FAILED,
    EXPIRED,
    NEEDS_PROCESSING,
    NEEDS_REFUND,
    REFUNDED
}
