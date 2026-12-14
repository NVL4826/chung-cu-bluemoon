package com.bluemoon.apartment.common.security;

import com.bluemoon.apartment.common.error.InvalidRequestException;

import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.Set;

/**
 * Chính sách mật khẩu duy nhất của hệ thống (SRS BR-NV02-07): tối thiểu 15 ký tự khi mật khẩu
 * là yếu tố xác thực duy nhất, tối đa 128, chuẩn hoá NFC, chặn giá trị phổ biến và giá trị
 * theo ngữ cảnh (chứa tên đăng nhập/họ tên). Không đổi mật khẩu định kỳ.
 */
public final class PasswordPolicy {
    public static final int MIN_LENGTH = 15;
    public static final int MAX_LENGTH = 128;

    private static final Set<String> COMMON = Set.of(
            "passwordpassword", "123456789012345", "qwertyuiop12345", "123456123456123",
            "password12345678", "letmeinletmein1", "iloveyouiloveyou", "adminadminadmin1",
            "bluemoonbluemoon", "chungcubluemoon1", "1234567890123456", "aaaaaaaaaaaaaaaa");

    private static final String GENERATED_CHARS =
            "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

    private PasswordPolicy() {
    }

    /** Trả về mật khẩu đã chuẩn hoá NFC sau khi qua kiểm tra, hoặc ném InvalidRequestException kèm lý do. */
    public static String validate(String rawPassword) {
        return validate(rawPassword, null, null);
    }

    public static String validate(String rawPassword, String username, String fullName) {
        if (rawPassword == null) {
            throw new InvalidRequestException("Password must be at least 15 characters");
        }
        String password = Normalizer.normalize(rawPassword, Normalizer.Form.NFC);
        int length = password.codePointCount(0, password.length());
        if (length < MIN_LENGTH) {
            throw new InvalidRequestException("Password must be at least 15 characters");
        }
        if (length > MAX_LENGTH) {
            throw new InvalidRequestException("Password must not exceed 128 characters");
        }
        String lower = password.toLowerCase(java.util.Locale.ROOT);
        if (COMMON.contains(lower)) {
            throw new InvalidRequestException("Password is too common");
        }
        for (String context : new String[] {username, fullName}) {
            if (context != null && context.length() >= 3
                    && lower.contains(context.trim().toLowerCase(java.util.Locale.ROOT))) {
                throw new InvalidRequestException("Password must not contain your username or name");
            }
        }
        return password;
    }

    /** Sinh mật khẩu ngẫu nhiên đủ dài cho UC018/UC025 (hệ thống sinh, BQT không tự đặt). */
    public static String generate() {
        SecureRandom random = new SecureRandom();
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 20; i++) {
            sb.append(GENERATED_CHARS.charAt(random.nextInt(GENERATED_CHARS.length())));
        }
        return sb.toString();
    }

    /** Thời gian chờ tăng dần sau các lần sai liên tiếp từ lần 5 (30 giây, gấp đôi, trần 1 giờ). */
    public static java.time.Duration lockoutWait(int failedAttempts) {
        if (failedAttempts < 5) {
            return java.time.Duration.ZERO;
        }
        long seconds = 30L << Math.min(failedAttempts - 5, 7);
        return java.time.Duration.ofSeconds(Math.min(seconds, 3600));
    }
}
