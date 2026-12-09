package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.time.YearMonth;

public record FeeCollectionRequest(
        @NotNull(message = "Household ID is required") Integer householdId,
        @NotNull(message = "Fee type ID is required") Integer feeTypeId,
        @NotNull(message = "Year-month is required (format: YYYY-MM)") YearMonth yearMonth,
        @NotNull(message = "Amount is required") @Min(value = 0, message = "Amount must be positive") Double amount,
        Boolean isPaid,
        LocalDate paidDate,
        String paidBy,
        String collectedBy) {
}
