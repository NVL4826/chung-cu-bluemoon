package com.bluemoon.apartment.api.response;

import java.time.LocalDateTime;

public record FeeTypeResponse(
        Integer id,
        String name,
        String description,
        Double pricePerM2,
        Boolean isPerM2,
        Boolean isRequired,
        String createdBy,
        LocalDateTime createdAt) {
}
