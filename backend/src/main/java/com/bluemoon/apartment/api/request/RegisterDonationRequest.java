package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record RegisterDonationRequest(
        @NotNull(message = "Household ID cannot be null") Integer householdId,
        @NotNull(message = "Amount cannot be null") @Positive(message = "Amount must be positive") Long amountVnd) {
}
