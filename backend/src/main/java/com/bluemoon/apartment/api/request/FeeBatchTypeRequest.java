package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;
import jakarta.validation.constraints.NotNull;

public record FeeBatchTypeRequest(
        @NotNull(message = "Fee type ID cannot be null") Integer feeTypeId,
        @NotNull(message = "Calculation type cannot be null") FeeCalculationType calculationType,
        Long unitPriceVnd,
        Long onBehalfAmountVnd) {
}
