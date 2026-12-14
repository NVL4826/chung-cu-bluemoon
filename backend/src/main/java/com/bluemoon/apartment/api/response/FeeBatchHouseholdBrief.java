package com.bluemoon.apartment.api.response;

/** UC035 bước 2: một hộ có Khoản thu trong đợt thu (số căn/chủ hộ theo snapshot khi lập). */
public record FeeBatchHouseholdBrief(
        Integer householdId,
        String snapshotApartmentNumber,
        String snapshotHeadName,
        long itemCount,
        long totalDueVnd) {
}
