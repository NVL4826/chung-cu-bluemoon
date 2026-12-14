package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CancelInvoiceRequest(
        @NotBlank(message = "Cancel reason cannot be empty") @Size(max = 500, message = "Cancel reason must not exceed 500 characters") String reason) {
}
