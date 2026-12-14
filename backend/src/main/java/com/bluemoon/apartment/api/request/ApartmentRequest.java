package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.time.LocalDate;
import java.util.List;

public record ApartmentRequest(
        @NotBlank(message = "Apartment number cannot be empty") String apartmentNumber,
        @Min(value = 1, message = "Floor must be at least 1") Integer floor,
        String type,
        @NotNull(message = "Area cannot be null") @Positive(message = "Area must be positive")
        @Max(value = 1000, message = "Area must not exceed 1000 m2") Double areaM2,
        // UC012: danh sách chủ sở hữu ban đầu (ít nhất một dòng, đồng sở hữu được thêm nhiều dòng);
        // null = không gửi (giữ tương thích luồng cũ), rỗng = lỗi thiếu chủ sở hữu ban đầu.
        List<OwnershipRequest> owners,
        // Ngày hiệu lực áp chung cho mọi chủ sở hữu ban đầu; trống thì dùng startDate của từng dòng.
        LocalDate ownerStartDate,
        // C2: phiên bản căn hộ mong đợi khi cập nhật (null = không kiểm ở tầng service).
        Integer version) {

    public ApartmentRequest(String apartmentNumber, Integer floor, String type, Double areaM2) {
        this(apartmentNumber, floor, type, areaM2, null, null, null);
    }

    public ApartmentRequest(String apartmentNumber, Integer floor, String type, Double areaM2,
                            java.util.List<OwnershipRequest> owners, LocalDate ownerStartDate) {
        this(apartmentNumber, floor, type, areaM2, owners, ownerStartDate, null);
    }
}
