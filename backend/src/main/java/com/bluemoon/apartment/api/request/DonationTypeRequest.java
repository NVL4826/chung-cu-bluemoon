package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DonationTypeRequest(
        @NotBlank(message = "Name is required") @Size(max = 100, message = "Name must not exceed 100 characters") String name,
        @Size(max = 500, message = "Description must not exceed 500 characters") String description,
        // C2: phiên bản loại đóng góp mong đợi khi cập nhật (null = không kiểm ở tầng service).
        Integer version) {

    public DonationTypeRequest(String name, String description) {
        this(name, description, null);
    }
}
