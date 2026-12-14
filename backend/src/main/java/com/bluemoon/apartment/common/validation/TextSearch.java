package com.bluemoon.apartment.common.validation;

import java.text.Normalizer;
import java.util.Locale;

/** Tìm kiếm chữ không phân biệt dấu tiếng Việt/hoa thường (SRS NV01 lọc họ tên/chủ hộ/chủ sở hữu). */
public final class TextSearch {
    private TextSearch() {
    }

    /** Bỏ dấu tiếng Việt, chữ thường, gộp khoảng trắng; null/trống -> null. */
    public static String normalize(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String decomposed = Normalizer.normalize(raw.trim(), Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .replace('đ', 'd').replace('Đ', 'D');
        return decomposed.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    }

    public static boolean containsNormalized(String haystack, String needle) {
        String n = normalize(needle);
        if (n == null) {
            return true;
        }
        String h = normalize(haystack);
        return h != null && h.contains(n);
    }

    /** So khớp một phần không phân biệt hoa/thường, KHÔNG bỏ dấu (UC026/UC029/UC051/UC055 tiêu đề/tên loại). */
    public static boolean containsIgnoreCase(String haystack, String needle) {
        if (needle == null || needle.isBlank()) {
            return true;
        }
        return haystack != null
                && haystack.toLowerCase(Locale.ROOT).contains(needle.trim().toLowerCase(Locale.ROOT));
    }

    public static String trimToNull(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return raw.trim();
    }
}
