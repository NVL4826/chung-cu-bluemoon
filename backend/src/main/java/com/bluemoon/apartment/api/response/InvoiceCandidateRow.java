package com.bluemoon.apartment.api.response;

/**
 * UC039 bước 2: một hộ có Khoản thu trong đợt kèm một trong ba khả năng —
 * NO_INVOICE (a, chưa có hoá đơn nào), ONLY_CANCELLED (b, chỉ có hoá đơn đã huỷ),
 * HAS_ACTIVE_INVOICE (c, đã có hoá đơn chưa huỷ); lập hoá đơn chỉ ở (a)/(b) khi còn
 * Khoản thu chưa vô hiệu (canCreate).
 */
public record InvoiceCandidateRow(
        Integer householdId,
        String snapshotApartmentNumber,
        String snapshotHeadName,
        String capability,
        boolean canCreate,
        Integer activeInvoiceId,
        String activeInvoiceCode,
        long totalDueVnd,
        long activeItemCount) {
}
