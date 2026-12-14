package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DonationTypeRequest(
        @NotBlank(message = "Name is required") @Size(max = 200, message = "Name must not exceed 200 characters") String name,
        @Size(max = 1000, message = "Description must not exceed 1000 characters") String description) {
}
