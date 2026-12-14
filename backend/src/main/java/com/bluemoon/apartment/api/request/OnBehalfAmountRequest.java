package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

/** Số tiền thu hộ nhập cho một hộ trong đợt (SRS UC033). */
public record OnBehalfAmountRequest(
        @NotNull(message = "Household ID cannot be null") Integer householdId,
        @NotNull(message = "On-behalf amount cannot be null")
        @Positive(message = "On-behalf amount must be greater than 0") Long amountVnd) {
}
