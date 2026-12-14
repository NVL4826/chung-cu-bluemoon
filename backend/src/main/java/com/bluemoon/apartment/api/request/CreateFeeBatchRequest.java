package com.bluemoon.apartment.api.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

public record CreateFeeBatchRequest(
        String name,
        @NotNull(message = "Period cannot be null") YearMonth period,
        LocalDate dueDate,
        @NotEmpty(message = "Fee batch must contain at least one fee type") @Valid List<FeeBatchTypeRequest> types) {
}
