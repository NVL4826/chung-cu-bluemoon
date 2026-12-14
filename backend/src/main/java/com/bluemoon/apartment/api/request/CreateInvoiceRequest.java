package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotNull;

public record CreateInvoiceRequest(
        @NotNull(message = "Fee batch ID cannot be null") Integer feeBatchId,
        @NotNull(message = "Household ID cannot be null") Integer householdId,
        // Phiên bản đợt thu mong đợi khi lập hoá đơn (null = không kiểm ở tầng service).
        Integer batchVersion) {

    public CreateInvoiceRequest(Integer feeBatchId, Integer householdId) {
        this(feeBatchId, householdId, null);
    }
}
