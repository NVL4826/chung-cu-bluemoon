package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record DonationCampaignRequest(
        @NotBlank(message = "Campaign name is required") String name,
        @NotBlank(message = "Description is required") String description,
        @NotNull(message = "Start date is required") LocalDate startDate,
        LocalDate endDate,
        @Min(value = 0, message = "Target amount must be positive") Double targetAmount) {
}
