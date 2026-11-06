package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record DonationRequest(
        @NotNull(message = "Household ID is required") Integer householdId,
        @NotNull(message = "Donation campaign ID is required") Integer donationCampaignId,
        @NotNull(message = "Amount is required") @Min(value = 0, message = "Amount must be positive") Double amount,
        LocalDate donationDate) {
}
