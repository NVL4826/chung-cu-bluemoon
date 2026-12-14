package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record CashPaymentRequest(
        @NotNull(message = "Invoice ID cannot be null") Integer invoiceId,
        @NotEmpty(message = "At least one fee collection must be selected") List<Integer> feeCollectionIds) {
}
