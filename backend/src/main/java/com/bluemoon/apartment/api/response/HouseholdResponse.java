package com.bluemoon.apartment.api.response;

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
        List<PopulationChangeResponse> populationChanges) {
}
