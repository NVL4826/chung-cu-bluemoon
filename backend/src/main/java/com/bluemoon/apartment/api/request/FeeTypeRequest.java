package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record FeeTypeRequest(
        @NotBlank(message = "Fee type name is required") String name,
        @NotBlank(message = "Description is required") String description,
        @NotNull(message = "Price per m2 is required") @Min(value = 0, message = "Price per m2 must be positive") Double pricePerM2,
        @NotNull(message = "You must specify if this fee is calculated per m2") Boolean isPerM2,
        @NotNull(message = "You must specify if this fee is required") Boolean isRequired) {
}
