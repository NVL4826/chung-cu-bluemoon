package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotBlank;

public record QrRefundRequest(
        @NotBlank(message = "Refund transaction code is required") String refundTxCode,
        Boolean confirmedExternally) {
}
