package com.bluemoon.apartment.api.response;

/** Mật khẩu hệ thống sinh chỉ hiển thị một lần cho BQT bàn giao trực tiếp (SRS UC025). */
public record AdminResetResponse(String username, String temporaryPassword) {
}
