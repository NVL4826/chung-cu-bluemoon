package com.bluemoon.apartment.api.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

public record CreateFeeBatchRequest(
        @Size(max = 100, message = "Fee batch name must not exceed 100 characters") String name,
        @Size(max = 500, message = "Fee batch description must not exceed 500 characters") String description,
        @NotNull(message = "Period cannot be null") YearMonth period,
        LocalDate dueDate,
        @NotEmpty(message = "Fee batch must contain at least one fee type") @Valid List<FeeBatchTypeRequest> types,
        // C2: phiên bản đợt thu mong đợi khi cập nhật nháp (tạo mới để null).
        Integer version,
        // UC033: đợt gốc bị thay thế khi lập đợt thay thế ngay lúc tạo (tùy chọn).
        Integer replacesBatchId) {

    public CreateFeeBatchRequest(String name, String description, YearMonth period, LocalDate dueDate,
                                 List<FeeBatchTypeRequest> types) {
        this(name, description, period, dueDate, types, null, null);
    }

    public CreateFeeBatchRequest(String name, String description, YearMonth period, LocalDate dueDate,
                                 List<FeeBatchTypeRequest> types, Integer version) {
        this(name, description, period, dueDate, types, version, null);
    }
}
