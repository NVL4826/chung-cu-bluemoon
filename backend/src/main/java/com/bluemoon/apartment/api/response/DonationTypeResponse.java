package com.bluemoon.apartment.api.response;

import java.time.LocalDateTime;

public record DonationTypeResponse(Integer id, String name, String description, Boolean active,
                                   LocalDateTime createdAt,
                                   // UC029: thời điểm cập nhật gần nhất.
                                   LocalDateTime updatedAt,
                                   Integer version) {

    public DonationTypeResponse(Integer id, String name, String description, Boolean active,
                                LocalDateTime createdAt) {
        this(id, name, description, active, createdAt, null, null);
    }
}
