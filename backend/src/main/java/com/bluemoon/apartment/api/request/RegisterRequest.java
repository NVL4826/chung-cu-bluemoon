package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.UserRole;

import java.util.Set;

public record RegisterRequest(String username, String password, String email, String name, Set<UserRole> roles,
                              String phoneNumber, Integer birthYear, String apartmentNumber) {
    public RegisterRequest(String username, String password, String email, String name, Set<UserRole> roles) {
        this(username, password, email, name, roles, null, null, null);
    }
    public RegisterRequest {
        if (roles == null || roles.isEmpty()) {
            roles = Set.of(UserRole.USER);
        }
    }
}
