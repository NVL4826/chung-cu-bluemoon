package com.bluemoon.apartment.common.validation;

import com.bluemoon.apartment.common.error.InvalidRequestException;

import java.util.Locale;

/**
 * Biển số theo SRS NV05/BR-NV05-02: lưu dạng thô đã cắt khoảng trắng đầu/cuối (giữ nguyên hoa/thường,
 * khoảng trắng và gạch ngang bên trong như người dùng nhập); khoá đối chiếu = viết hoa, bỏ khoảng
 * trắng/gạch ngang. Sau chuẩn hoá khoá chỉ gồm chữ/số, không rỗng và tối đa 15 ký tự (không còn
 * tối thiểu 4 ký tự như bản cũ).
 */
public final class LicensePlateValidator {
    private LicensePlateValidator() {
    }

    /** Dạng lưu thô: chỉ cắt đầu/cuối; vẫn kiểm khoá hợp lệ để nhập liệu sai bị chặn sớm. */
    public static String raw(String rawPlate) {
        if (rawPlate == null || rawPlate.isBlank()) {
            throw new InvalidRequestException("License plate is required");
        }
        String trimmed = rawPlate.trim();
        validateKey(key(trimmed));
        return trimmed;
    }

    /** Khoá đối chiếu từ biển thô (hoặc từ khoá tìm): viết hoa, bỏ khoảng trắng/gạch ngang; không kiểm độ dài. */
    public static String key(String plate) {
        if (plate == null) {
            return "";
        }
        return plate.trim().toUpperCase(Locale.ROOT).replaceAll("[\\s-]", "");
    }

    /** Chuẩn hoá + kiểm hợp lệ (tương thích điểm gọi cũ): trả về khoá đối chiếu. */
    public static String normalize(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new InvalidRequestException("License plate is required");
        }
        String normalized = key(raw);
        validateKey(normalized);
        return normalized;
    }

    private static void validateKey(String normalized) {
        if (!normalized.matches("[A-Z0-9]{1,15}")) {
            throw new InvalidRequestException("License plate must contain 1-15 letters or digits after normalization");
        }
    }
}
