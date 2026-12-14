package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

/** UC043: số tiền đăng ký đóng góp của hộ (đồng, nguyên dương). */
public record UpdateDonationAmountRequest(
        @NotNull(message = "Amount cannot be null")
        @Positive(message = "Amount must be positive") Long amountVnd,
        // C2: phiên bản khoản đóng góp mong đợi khi sửa số tiền (null = không kiểm ở tầng service).
        Integer version) {

    public UpdateDonationAmountRequest(Long amountVnd) {
        this(amountVnd, null);
    }
}
