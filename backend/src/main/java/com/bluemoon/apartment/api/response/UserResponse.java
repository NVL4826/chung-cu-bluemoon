package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.UserRole;

import java.time.LocalDateTime;
import java.util.Set;

public record UserResponse(
        String id,
        String username,
        String email,
        String name,
        Set<UserRole> roles,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        LocalDateTime lastLoginAt) {
}
