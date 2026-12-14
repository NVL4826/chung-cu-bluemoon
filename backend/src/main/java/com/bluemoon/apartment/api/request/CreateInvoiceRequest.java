package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotNull;

public record CreateInvoiceRequest(
        @NotNull(message = "Fee batch ID cannot be null") Integer feeBatchId,
        @NotNull(message = "Household ID cannot be null") Integer householdId) {
}
