package com.bluemoon.apartment.api.response;

/** UC050 bước 4: phương tiện đang gửi gắn tại vị trí tại thời điểm xem (null khi trống). */
public record VehicleBySlotView(ParkingSlotResponse slot, VehicleResponse vehicle) {
}
