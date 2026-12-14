package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record VehicleRequest(
        @NotNull(message = "Household ID is required") Integer householdId,
        @NotBlank(message = "License plate is required") String licensePlate,
        @NotNull(message = "Vehicle type is required") VehicleType type,
        LocalDate registeredDate,
        // UC047: vị trí gửi tùy chọn (chỉ kênh BQT đăng ký trực tiếp).
        Integer parkingSlotId,
        // UC047/UC048: xác nhận tiếp tục sau cảnh báo biển từng thuộc xe đã ngừng/đã huỷ.
        Boolean confirmPlateHistory) {

    public VehicleRequest(Integer householdId, String licensePlate, VehicleType type, LocalDate registeredDate) {
        this(householdId, licensePlate, type, registeredDate, null, null);
    }
}
