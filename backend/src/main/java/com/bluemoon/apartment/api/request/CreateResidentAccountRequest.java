package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record CreateResidentAccountRequest(
        @NotNull(message = "Resident ID cannot be null") Integer residentId,
        @NotBlank(message = "Username is required") String username) {
}
