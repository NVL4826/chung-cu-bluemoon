package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record HouseholdResponse(
        Integer id,
        String householdCode,
        String apartmentNumber,
        Double areaM2,
        String address,
        String ownerName,
        String phoneNumber,
        LocalDateTime registrationDate,
        Integer residentCount,
        LocalDateTime createdAt,
        List<ResidentResponse> members,
        List<DonationResponse> donations,
        List<FeeCollectionResponse> feeCollections,
        List<PopulationChangeResponse> populationChanges,
        // UC005/UC006: trạng thái hộ, ngày kết thúc (chỉ hộ đã kết thúc), liên lạc riêng của hộ.
        HouseholdStatus status,
        LocalDate endedDate,
        String contactEmail,
        // Chủ hộ đang hiệu lực (hộ đang sinh sống) hoặc chủ hộ cuối cùng (hộ đã kết thúc).
        String headName,
        Integer version) {

    public HouseholdResponse(Integer id, String householdCode, String apartmentNumber, Double areaM2,
                             String address, String ownerName, String phoneNumber,
                             LocalDateTime registrationDate, Integer residentCount, LocalDateTime createdAt,
                             List<ResidentResponse> members, List<DonationResponse> donations,
                             List<FeeCollectionResponse> feeCollections,
                             List<PopulationChangeResponse> populationChanges) {
        this(id, householdCode, apartmentNumber, areaM2, address, ownerName, phoneNumber, registrationDate,
                residentCount, createdAt, members, donations, feeCollections, populationChanges,
                null, null, null, null, null);
    }
}
