package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.OwnerType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record OwnershipRequest(
        @NotNull(message = "Owner type cannot be null") OwnerType ownerType,
        @NotBlank(message = "Owner name cannot be empty") String name,
        String phoneNumber,
        String email,
        @NotNull(message = "Start date cannot be null") LocalDate startDate,
        // Lý do gán chủ sở hữu — tùy chọn (UC013), lưu vào lịch sử sở hữu.
        @jakarta.validation.constraints.Size(max = 500, message = "Reason must not exceed 500 characters") String reason,
        // C2: phiên bản chủ sở hữu mong đợi khi cập nhật (null = không kiểm ở tầng service).
        Integer version) {

    public OwnershipRequest(OwnerType ownerType, String name, String phoneNumber, String email,
                            LocalDate startDate) {
        this(ownerType, name, phoneNumber, email, startDate, null, null);
    }

    public OwnershipRequest(OwnerType ownerType, String name, String phoneNumber, String email,
                            LocalDate startDate, Integer version) {
        this(ownerType, name, phoneNumber, email, startDate, null, version);
    }
}
