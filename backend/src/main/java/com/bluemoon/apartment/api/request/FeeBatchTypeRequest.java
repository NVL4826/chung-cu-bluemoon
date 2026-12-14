package com.bluemoon.apartment.api.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import java.util.List;

/**
 * Cấu hình một Loại khoản thu trong đợt (SRS UC033). Cách tính lấy theo cách tính dự kiến của loại,
 * nên không nhận lại ở đây. Trường nào dùng tùy cách tính:
 * <ul>
 *     <li>PER_AREA: {@code unitPriceVnd} (đồng/m²).</li>
 *     <li>PER_VEHICLE: {@code motorbikePriceVnd} và {@code carPriceVnd}.</li>
 *     <li>COLLECTION_ON_BEHALF: {@code onBehalfAmounts} theo từng hộ; hộ không có dòng = không áp.</li>
 * </ul>
 */
public record FeeBatchTypeRequest(
        @NotNull(message = "Fee type ID cannot be null") Integer feeTypeId,
        Long unitPriceVnd,
        Long motorbikePriceVnd,
        Long carPriceVnd,
        @Valid List<OnBehalfAmountRequest> onBehalfAmounts) {
}
