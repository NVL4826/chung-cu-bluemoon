package com.bluemoon.apartment.api.response;

import java.time.LocalDateTime;

public record HistoryRecordResponse(
        Integer id, String entityType, String entityId, String actionType, LocalDateTime timestamp,
        String performedBy, String details) {
}
