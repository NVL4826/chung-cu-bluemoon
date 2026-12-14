package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;

import java.time.LocalDateTime;

public record FeeTypeResponse(
        Integer id,
        String name,
        String description,
        FeeCalculationType calculationType,
        Boolean active,
        String createdBy,
        LocalDateTime createdAt) {
}
