package com.bluemoon.apartment.api.response;

import java.util.List;

/** Kết quả xem trước căn cứ trước phát hành (SRS UC033): các dòng khoản sẽ sinh + xung đột trùng lặp. */
public record FeeBatchPreviewResponse(
        Integer feeBatchId,
        List<Row> rows,
        List<String> conflicts,
        long totalAmountVnd,
        long householdCount) {

    public record Row(Integer householdId, String householdCode, String apartmentNumber,
                      Integer feeTypeId, String feeTypeName, long amountVnd, String basis) {
    }
}
