package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;

import java.util.List;

public record FeeBatchTypeResponse(Integer id, Integer feeTypeId, String feeTypeName,
                                   FeeCalculationType calculationType, Long unitPriceVnd,
                                   Long motorbikePriceVnd, Long carPriceVnd,
                                   List<OnBehalfAmount> onBehalfAmounts) {

    /** Số tiền thu hộ đã nhập cho một hộ trong đợt (chỉ có với cách tính COLLECTION_ON_BEHALF). */
    public record OnBehalfAmount(Integer householdId, String householdCode, Long amountVnd) {
    }
}
