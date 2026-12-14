package com.bluemoon.apartment.api.response;

/** Tài khoản cư dân vừa tạo (SRS UC018) kèm mật khẩu hệ thống sinh để bàn giao trực tiếp một lần. */
public record ResidentAccountCreatedResponse(UserResponse user, String temporaryPassword) {
}
