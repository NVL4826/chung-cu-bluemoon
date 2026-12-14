package com.bluemoon.apartment.common.validation;

import com.bluemoon.apartment.common.error.InvalidRequestException;

import java.util.Locale;

/**
 * Chuẩn hoá biển số khi lưu/đối chiếu (SRS NV05): cắt đầu/cuối, bỏ khoảng trắng và gạch ngang,
 * viết hoa; kết quả gồm chữ/số, tối đa 15 ký tự.
 */
public final class LicensePlateValidator {
    private LicensePlateValidator() {
    }

    public static String normalize(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new InvalidRequestException("License plate is required");
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT).replaceAll("[\\s-]", "");
        if (!normalized.matches("[A-Z0-9]{4,15}")) {
            throw new InvalidRequestException("License plate must contain 4-15 letters or digits");
        }
        return normalized;
    }
}
