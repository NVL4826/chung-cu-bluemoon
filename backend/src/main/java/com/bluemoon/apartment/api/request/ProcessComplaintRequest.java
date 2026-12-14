package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ProcessComplaintRequest(
        @NotBlank(message = "Response is required")
        @Size(max = 5000, message = "Response must not exceed 5000 characters") String response) {
}
