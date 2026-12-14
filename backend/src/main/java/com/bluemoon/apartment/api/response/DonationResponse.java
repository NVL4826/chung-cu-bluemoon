package com.bluemoon.apartment.api.response;

import com.fasterxml.jackson.annotation.JsonFormat;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record DonationResponse(
        Integer id,
        Integer householdId,
        String householdCode,
        String apartmentNumber,
        Integer donationCampaignId,
        String campaignName,
        Double amount,
        @JsonFormat(pattern = "yyyy-MM-dd") LocalDate donationDate,
        String createdBy,
        @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss") LocalDateTime createdAt,
        com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus registrationStatus,
        Integer version) {

    public DonationResponse(Integer id, Integer householdId, String householdCode, String apartmentNumber,
                            Integer donationCampaignId, String campaignName, Double amount,
                            java.time.LocalDate donationDate, String createdBy, java.time.LocalDateTime createdAt,
                            com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus registrationStatus) {
        this(id, householdId, householdCode, apartmentNumber, donationCampaignId, campaignName, amount,
                donationDate, createdBy, createdAt, registrationStatus, null);
    }
}
