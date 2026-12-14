package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

/** UC009 luồng 4e: gia hạn tạm trú — chỉ nhập ngày kết thúc mới, không sinh biến động mới. */
public record ExtendTemporaryResidenceRequest(
        @NotNull(message = "Resident ID is required") Integer residentId,
        Integer householdId,
        @NotNull(message = "New end date is required") LocalDate newEndDate,
        // C2: phiên bản hồ sơ cư dân mong đợi (null = không kiểm ở tầng service).
        Integer version) {

    public ExtendTemporaryResidenceRequest(Integer residentId, Integer householdId, LocalDate newEndDate) {
        this(residentId, householdId, newEndDate, null);
    }
}
