package com.bluemoon.apartment.api.response;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record DonationCampaignResponse(
        Integer id,
        String name,
        String description,
        LocalDate startDate,
        LocalDate endDate,
        Double targetAmount,
        Double totalDonated,
        Double remainingAmount,
        Integer totalDonors,
        Boolean isActive,
        String createdBy,
        LocalDateTime createdAt,
        com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus status,
        Integer donationTypeId) {
}
