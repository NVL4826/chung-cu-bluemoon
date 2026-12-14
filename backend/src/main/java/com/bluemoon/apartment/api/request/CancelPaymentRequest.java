package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotBlank;

public record CancelPaymentRequest(
        @NotBlank(message = "Cancel reason cannot be empty") String reason,
        String refundTxCode,
        Boolean refundConfirmed) {
}
