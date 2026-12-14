package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record ResidentVehicleRegisterRequest(
        @NotNull(message = "Household ID is required") Integer householdId,
        @NotBlank(message = "License plate is required") String licensePlate,
        @NotNull(message = "Vehicle type is required") VehicleType type,
        // UC047: xác nhận tiếp tục sau cảnh báo biển từng thuộc xe đã ngừng/đã huỷ.
        Boolean confirmPlateHistory) {

    public ResidentVehicleRegisterRequest(Integer householdId, String licensePlate, VehicleType type) {
        this(householdId, licensePlate, type, null);
    }
}
