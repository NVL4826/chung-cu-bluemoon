package com.bluemoon.apartment.api.response;

import java.util.List;

/**
 * UC035 bước 4: Khoản thu của một hộ trong một đợt thu đã phát hành — sắp tên loại tăng dần,
 * khoản đã vô hiệu do thay thế đợt mang nhãn replaced, và nhãn chính duy nhất
 * "Tổng phải nộp trong đợt" (toàn đợt của hộ, không đổi theo lọc loại khoản; loại khoản vô hiệu).
 */
public record FeeBatchHouseholdCollectionsView(
        Integer feeBatchId,
        String feeBatchName,
        Integer householdId,
        String snapshotApartmentNumber,
        String snapshotHeadName,
        List<FeeCollectionResponse> items,
        long totalDueInBatchVnd) {
}
