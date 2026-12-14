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
        LocalDateTime createdAt) {
}
