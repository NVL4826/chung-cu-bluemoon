package com.bluemoon.apartment.api.response;

import java.time.LocalDateTime;
import java.util.List;

public record ApartmentResponse(
        Integer id,
        String code,
        String apartmentNumber,
        Integer floor,
        String type,
        Double areaM2,
        boolean occupied,
        List<OwnershipResponse> activeOwners,
        List<OwnershipResponse> ownershipHistory,
        LocalDateTime createdAt,
        // UC011: hộ đang sinh sống tại căn hộ (chỉ khi đang ở) — chủ hộ và liên lạc riêng của hộ.
        Integer currentHouseholdId,
        String currentHeadName,
        String currentHouseholdPhoneNumber,
        String currentHouseholdContactEmail,
        Integer version) {

    public ApartmentResponse(Integer id, String code, String apartmentNumber, Integer floor, String type,
                             Double areaM2, boolean occupied, List<OwnershipResponse> activeOwners,
                             List<OwnershipResponse> ownershipHistory, LocalDateTime createdAt) {
        this(id, code, apartmentNumber, floor, type, areaM2, occupied, activeOwners, ownershipHistory, createdAt,
                null, null, null, null, null);
    }
}
