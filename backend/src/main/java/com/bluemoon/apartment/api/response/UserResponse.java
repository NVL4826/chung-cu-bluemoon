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
        LocalDateTime lastLoginAt,
        com.bluemoon.apartment.domain.vocabulary.AccountStatus status,
        com.bluemoon.apartment.domain.vocabulary.AccountSource source,
        Boolean mustChangePassword,
        String phoneNumber,
        Integer residentId,
        // UC024: hồ sơ cư dân gắn với tài khoản và số căn hộ của hộ hiện tại/gần nhất của hồ sơ đó.
        String residentFullName,
        String apartmentNumber,
        Boolean passwordInvalidated,
        // Tài khoản đã huỷ khi đang chờ kích hoạt: tên đăng nhập cũ đã giải phóng để dùng lại (UC019/UC024).
        Boolean usernameReleased,
        Integer version,
        // UC024/C3: thời điểm kích hoạt gần nhất (null khi chưa từng kích hoạt).
        java.time.LocalDateTime lastActivatedAt,
        // C3 (UC020): loại khoá — ADMIN_LOCKED (BQT khoá) / TEMPORARY_LOCKOUT (giới hạn do sai liên tiếp)
        // / PASSWORD_INVALIDATED (vô hiệu do sai liên tiếp); null khi không bị khoá/giới hạn.
        String lockKind,
        // UC019: thông tin tự khai khi tự đăng ký để BQT đối chiếu với hồ sơ cư dân.
        Integer declaredBirthYear,
        String declaredApartmentNumber) {

    public UserResponse(String id, String username, String email, String name, Set<UserRole> roles,
                        LocalDateTime createdAt, LocalDateTime updatedAt, LocalDateTime lastLoginAt,
                        com.bluemoon.apartment.domain.vocabulary.AccountStatus status,
                        com.bluemoon.apartment.domain.vocabulary.AccountSource source,
                        Boolean mustChangePassword, String phoneNumber, Integer residentId) {
        this(id, username, email, name, roles, createdAt, updatedAt, lastLoginAt, status, source,
                mustChangePassword, phoneNumber, residentId, null, null, null, null, null, null, null, null, null);
    }
}
