package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.NotificationAudience;

import java.time.LocalDateTime;

public record NotificationResponse(
        Integer id,
        String title,
        String content,
        NotificationAudience audience,
        Integer householdId,
        String householdLabel,
        Integer feeBatchId,
        String feeBatchName,
        Boolean active,
        Boolean systemGenerated,
        String sourceEvent,
        String createdBy,
        LocalDateTime sentAt,
        LocalDateTime retractedAt,
        String retractedBy) {
}
