package com.bluemoon.apartment.api.response;

import java.time.LocalDateTime;

public record ParkingSlotResponse(
        Integer id,
        String code,
        String area,
        String description,
        Boolean stopped,
        Boolean occupied,
        Integer currentVehicleId,
        LocalDateTime createdAt,
        // UC050: trạng thái gắn đầy đủ EMPTY/OCCUPIED/STOPPED và biển số xe đang gắn.
        String occupancyStatus,
        String currentVehiclePlate,
        Boolean everAssigned) {

    public ParkingSlotResponse(Integer id, String code, String area, String description, Boolean stopped,
                               Boolean occupied, Integer currentVehicleId, LocalDateTime createdAt) {
        this(id, code, area, description, stopped, occupied, currentVehicleId, createdAt, null, null, null);
    }
}
