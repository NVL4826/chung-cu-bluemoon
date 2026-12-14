package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.List;

/** UC026: chi tiết Loại khoản thu kèm mọi Đợt thu đã cấu hình dùng loại này. */
public record FeeTypeDetailResponse(FeeTypeResponse feeType, List<FeeBatchBrief> batches) {

    public record FeeBatchBrief(Integer id, YearMonth period, FeeBatchStatus status, LocalDate dueDate,
                                LocalDateTime createdAt) {
    }
}
