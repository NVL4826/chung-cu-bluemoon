package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;

public record FeeBatchTypeResponse(Integer id, Integer feeTypeId, String feeTypeName,
                                   FeeCalculationType calculationType, Long unitPriceVnd, Long onBehalfAmountVnd) {
}
