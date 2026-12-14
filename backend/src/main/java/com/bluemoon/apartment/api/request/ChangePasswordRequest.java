package com.bluemoon.apartment.api.request;

import jakarta.validation.constraints.NotBlank;

public record ChangePasswordRequest(
        @NotBlank(message = "Current password is required") String currentPassword,
        @NotBlank(message = "New password is required") String newPassword,
        // UC023: nhập lại mật khẩu mới (kiểm khớp ở service khi được gửi).
        String confirmNewPassword) {

    public ChangePasswordRequest(String currentPassword, String newPassword) {
        this(currentPassword, newPassword, null);
    }
}
