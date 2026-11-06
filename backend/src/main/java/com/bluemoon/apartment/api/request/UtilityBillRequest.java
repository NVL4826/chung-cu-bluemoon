package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.UtilityType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record UtilityBillRequest(
        @NotNull(message = "Household ID is required") Integer householdId,
        @NotBlank(message = "Month year is required") String monthYear,
        @NotNull(message = "Utility type is required") UtilityType type,
        @NotNull(message = "Amount is required") @Positive(message = "Amount must be positive") Double amount) {
}
