package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.VehicleType;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record VehicleResponse(
        Integer id,
        Integer householdId,
        String licensePlate,
        VehicleType type,
        LocalDate registeredDate,
        Boolean isActive,
        String createdBy,
        LocalDateTime createdAt,
        com.bluemoon.apartment.domain.vocabulary.VehicleStatus status,
        String statusReason,
        Integer parkingSlotId,
        String parkingSlotCode,
        // UC050: số căn/chủ hộ của xe và nhãn hộ đã kết thúc cư trú khi hộ của xe đã kết thúc.
        String apartmentNumber,
        String householdHeadName,
        Boolean householdEnded,
        // UC046 bước 6: thời điểm chuyển trạng thái hiện tại (đăng ký khi chờ/đang gửi,
        // ngừng/huỷ khi đã ngừng/đã huỷ).
        LocalDateTime statusChangedAt,
        Integer version,
        // UC048 bước 2: xe đã phát sinh Khoản thu phí gửi xe chưa (để xác định hủy đăng ký sai áp dụng được).
        Boolean hasFeeItems) {

    public VehicleResponse(Integer id, Integer householdId, String licensePlate, VehicleType type,
                           LocalDate registeredDate, Boolean isActive, String createdBy, LocalDateTime createdAt,
                           com.bluemoon.apartment.domain.vocabulary.VehicleStatus status, String statusReason,
                           Integer parkingSlotId, String parkingSlotCode) {
        this(id, householdId, licensePlate, type, registeredDate, isActive, createdBy, createdAt, status,
                statusReason, parkingSlotId, parkingSlotCode, null, null, null, null, null, null);
    }
}
