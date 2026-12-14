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
        Integer version,
        // UC044: ghi nhận nộp hiệu lực gần nhất (để hủy ghi nhận tiền mặt sai kèm lý do).
        Integer paymentRecordId) {

    public DonationResponse(Integer id, Integer householdId, String householdCode, String apartmentNumber,
                            Integer donationCampaignId, String campaignName, Double amount,
                            java.time.LocalDate donationDate, String createdBy, java.time.LocalDateTime createdAt,
                            com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus registrationStatus) {
        this(id, householdId, householdCode, apartmentNumber, donationCampaignId, campaignName, amount,
                donationDate, createdBy, createdAt, registrationStatus, null, null);
    }
}
