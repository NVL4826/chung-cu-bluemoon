package com.bluemoon.apartment.common.validation;

import com.bluemoon.apartment.common.error.InvalidRequestException;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Chuẩn hoá/kiểm tra định dạng liên lạc dùng chung toàn hệ thống (SRS đã chốt):
 * số điện thoại cá nhân/liên lạc hộ gồm 9-11 chữ số; chủ tổ chức gồm 1-19 chữ số, được phép
 * dấu '+' ở đầu; email tối đa 254 ký tự, phần trước '@' tối đa 64, lưu chữ thường sau khi cắt
 * khoảng trắng đầu/cuối. Giá trị trống (null/blank) được coi là không nhập và trả null.
 */
public final class ContactValidator {
    private static final Pattern INDIVIDUAL_PHONE = Pattern.compile("^\\d{9,11}$");
    private static final Pattern ORGANIZATION_PHONE = Pattern.compile("^\\+?\\d{1,19}$");
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private ContactValidator() {
    }

    public static String normalizeIndividualPhone(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String phone = raw.trim();
        if (!INDIVIDUAL_PHONE.matcher(phone).matches()) {
            throw new InvalidRequestException("Phone number must contain 9-11 digits");
        }
        return phone;
    }

    public static String normalizeOrganizationPhone(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String phone = raw.trim();
        if (!ORGANIZATION_PHONE.matcher(phone).matches()) {
            throw new InvalidRequestException("Organization phone must contain 1-19 digits, optionally starting with +");
        }
        return phone;
    }

    public static String normalizeEmail(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String email = raw.trim().toLowerCase(Locale.ROOT);
        if (email.length() > 254) {
            throw new InvalidRequestException("Email must not exceed 254 characters");
        }
        int at = email.indexOf('@');
        if (at < 0 || at > 64 || !EMAIL.matcher(email).matches()) {
            throw new InvalidRequestException("Invalid email format");
        }
        return email;
    }
}
