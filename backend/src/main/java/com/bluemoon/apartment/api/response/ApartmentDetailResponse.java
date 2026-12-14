package com.bluemoon.apartment.api.response;

import org.springframework.data.domain.Page;

import java.time.LocalDateTime;
import java.util.List;

/** UC011: hồ sơ căn hộ, chủ đang hiệu lực, lịch sử sở hữu có phân trang và khối hộ đang sinh sống. */
public record ApartmentDetailResponse(
        Integer id,
        String code,
        String apartmentNumber,
        Integer floor,
        String type,
        Double areaM2,
        boolean occupied,
        List<OwnershipResponse> activeOwners,
        Page<OwnershipResponse> ownershipHistory,
        LocalDateTime createdAt,
        Integer currentHouseholdId,
        String currentHeadName,
        String currentHouseholdPhoneNumber,
        String currentHouseholdContactEmail) {
}
