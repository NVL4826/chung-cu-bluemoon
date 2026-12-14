package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.UserRole;

import java.util.Set;

public record RegisterRequest(String username, String password, String email, String name, Set<UserRole> roles,
                              String phoneNumber, Integer birthYear, String apartmentNumber,
                              // C3 (UC021 chống bot): mã xác nhận phía client; chỉ kiểm khi máy chủ cấu hình token.
                              String captchaToken) {
    public RegisterRequest(String username, String password, String email, String name, Set<UserRole> roles) {
        this(username, password, email, name, roles, null, null, null, null);
    }

    public RegisterRequest(String username, String password, String email, String name, Set<UserRole> roles,
                           String phoneNumber, Integer birthYear, String apartmentNumber) {
        this(username, password, email, name, roles, phoneNumber, birthYear, apartmentNumber, null);
    }
    public RegisterRequest {
        if (roles == null || roles.isEmpty()) {
            roles = Set.of(UserRole.USER);
        }
    }
}
