package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.NotificationAudience;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record SendNotificationRequest(
        @NotBlank(message = "Title is required")
        @Size(max = 200, message = "Title must not exceed 200 characters") String title,
        @NotBlank(message = "Content is required")
        @Size(max = 5000, message = "Content must not exceed 5000 characters") String content,
        @NotNull(message = "Audience is required") NotificationAudience audience,
        Integer householdId,
        Integer feeBatchId) {
}
