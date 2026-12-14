package com.bluemoon.apartment.domain.vocabulary;

/**
 * Ba vai trò duy nhất: SUPER_ADMIN (root, toàn quyền kể cả quản lý tài khoản admin),
 * ADMIN (Ban quản trị thường — quản lý cư dân/hộ/phí/xe... nhưng không tạo hay thăng cấp
 * tài khoản admin và không đụng tài khoản SUPER_ADMIN), USER (cư dân tự phục vụ).
 */
public enum UserRole {
    SUPER_ADMIN,
    ADMIN,
    USER
}
