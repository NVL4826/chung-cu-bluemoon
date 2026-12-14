package com.bluemoon.apartment.common.security;

import com.bluemoon.apartment.common.error.InvalidRequestException;

import java.util.Locale;

/** Tên đăng nhập theo SRS NV02: 4-30 ký tự [a-z0-9._], không mở đầu/kết thúc bằng '.'/'_', không hai ký tự đặc biệt liền nhau; lưu chữ thường. */
public final class UsernameValidator {
    private UsernameValidator() {
    }

    public static String normalize(String raw) {
        return raw == null ? null : raw.trim().toLowerCase(Locale.ROOT);
    }

    public static String validate(String raw) {
        String username = normalize(raw);
        if (username == null || username.length() < 4 || username.length() > 30
                || !username.matches("[a-z0-9._]+")
                || username.startsWith(".") || username.startsWith("_")
                || username.endsWith(".") || username.endsWith("_")
                || username.contains("..") || username.contains("__")
                || username.contains("._") || username.contains("_.")) {
            throw new InvalidRequestException(
                    "Username must be 4-30 characters using a-z, 0-9, '.' and '_', "
                            + "not starting or ending with '.'/'_', without consecutive special characters");
        }
        return username;
    }
}
