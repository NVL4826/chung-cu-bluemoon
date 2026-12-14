package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotBlank;

public record QrResolveRequest(@NotBlank(message = "Action is required") String action) {
}
