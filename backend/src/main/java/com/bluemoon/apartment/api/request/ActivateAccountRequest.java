package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotNull;

public record ActivateAccountRequest(@NotNull(message = "Resident ID cannot be null") Integer residentId) {
}
