package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record DonationCampaignRequest(
        @NotBlank(message = "Campaign name is required")
        @Size(max = 100, message = "Campaign name must not exceed 100 characters") String name,
        @Size(max = 500, message = "Description must not exceed 500 characters") String description,
        @NotNull(message = "Start date is required") LocalDate startDate,
        LocalDate endDate,
        @Positive(message = "Target amount must be positive") Double targetAmount,
        @NotNull(message = "Donation type is required") Integer donationTypeId,
        // C2: phiên bản đợt đóng góp mong đợi khi cập nhật (null = không kiểm ở tầng service).
        Integer version) {

    public DonationCampaignRequest(String name, String description, LocalDate startDate,
                                   LocalDate endDate, Double targetAmount) {
        this(name, description, startDate, endDate, targetAmount, null, null);
    }

    public DonationCampaignRequest(String name, String description, LocalDate startDate,
                                   LocalDate endDate, Double targetAmount, Integer donationTypeId) {
        this(name, description, startDate, endDate, targetAmount, donationTypeId, null);
    }
}
