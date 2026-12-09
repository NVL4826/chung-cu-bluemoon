package com.bluemoon.apartment.api.request;

public record ResetPasswordRequest(String username, String code, String newPassword) {
}
