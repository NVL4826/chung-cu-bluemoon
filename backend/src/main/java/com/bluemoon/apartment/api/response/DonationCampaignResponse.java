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
        Integer donationTypeId,
        // UC036: tên Loại đóng góp và nhãn "đã đóng (hết thời gian)" suy từ thời gian kết thúc.
        String donationTypeName,
        boolean closedByTime,
        String displayStatus,
        Integer version) {

    public DonationCampaignResponse(Integer id, String name, String description, LocalDate startDate,
                                    LocalDate endDate, Double targetAmount, Double totalDonated,
                                    Double remainingAmount, Integer totalDonors, Boolean isActive,
                                    String createdBy, LocalDateTime createdAt,
                                    com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus status,
                                    Integer donationTypeId) {
        this(id, name, description, startDate, endDate, targetAmount, totalDonated, remainingAmount, totalDonors,
                isActive, createdBy, createdAt, status, donationTypeId, null, false, null, null);
    }
}
