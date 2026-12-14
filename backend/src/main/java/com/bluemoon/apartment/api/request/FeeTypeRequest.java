package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record FeeTypeRequest(
        @NotBlank(message = "Fee type name is required")
        @Size(max = 100, message = "Fee type name must not exceed 100 characters") String name,
        @Size(max = 500, message = "Description must not exceed 500 characters") String description,
        @NotNull(message = "Calculation type is required") FeeCalculationType calculationType) {
}
