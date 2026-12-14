package com.bluemoon.apartment.api.response;

import java.util.List;

/** Kết quả xem trước căn cứ trước phát hành (SRS UC033): các dòng khoản sẽ sinh + xung đột trùng lặp. */
public record FeeBatchPreviewResponse(
        Integer feeBatchId,
        List<Row> rows,
        List<String> conflicts,
        long totalAmountVnd,
        long householdCount,
        // UC033: hộ/loại không sinh Khoản thu kèm lý do (hộ đã kết thúc, số tiền bằng 0, đã nộp ở đợt gốc...).
        List<SkippedRow> skipped) {

    public FeeBatchPreviewResponse(Integer feeBatchId, List<Row> rows, List<String> conflicts,
                                   long totalAmountVnd, long householdCount) {
        this(feeBatchId, rows, conflicts, totalAmountVnd, householdCount, List.of());
    }

    public record Row(Integer householdId, String householdCode, String apartmentNumber,
                      Integer feeTypeId, String feeTypeName, long amountVnd, String basis) {
    }

    public record SkippedRow(Integer householdId, String householdCode, String apartmentNumber,
                             Integer feeTypeId, String feeTypeName, String reason) {
    }
}
