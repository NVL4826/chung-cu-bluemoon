package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.ComplaintStatus;
import com.bluemoon.apartment.domain.vocabulary.ComplaintType;

import java.time.LocalDateTime;

public record ComplaintResponse(
        Integer id,
        Integer householdId,
        String householdLabel,
        ComplaintType type,
        String title,
        String content,
        ComplaintStatus status,
        LocalDateTime submittedAt,
        String submittedBy,
        LocalDateTime receivedAt,
        String receivedBy,
        LocalDateTime processedAt,
        String processedBy,
        String response) {
}
