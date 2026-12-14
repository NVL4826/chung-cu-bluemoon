package com.bluemoon.apartment.api.response;

import java.util.List;

/**
 * Kết quả thống kê NV01 (UC004 nhân khẩu, UC014 căn hộ): thuần đọc tổng hợp tại thời điểm
 * thống kê, mỗi giá trị kèm số lượng và tỷ lệ phần trăm (một chữ số thập phân) trên tổng
 * phạm vi; tỷ lệ trống (null) khi tổng phạm vi bằng 0.
 */
public final class Nv01Stats {
    private Nv01Stats() {
    }

    /** Một dòng giá trị của tiêu chí: mã giá trị, số lượng (người/căn) và tỷ lệ % trên tổng phạm vi. */
    public record Row(String value, long count, Double percentage) {
    }

    /**
     * UC004: bảng đếm cư dân theo một tiêu chí (AGE/GENDER/RESIDENCY_STATUS) và phạm vi
     * (RESIDING/ENDED/ALL). Mọi giá trị thuộc phạm vi đều có dòng kể cả khi bằng 0 (luồng 6a).
     */
    public record ResidentStatsView(String criterion, String scope, String viewedAt,
                                    long total, List<Row> rows) {
    }

    /**
     * UC014: bảng đếm căn hộ theo một tiêu chí (STATUS/FLOOR/TYPE/AREA) trên toàn bộ danh mục.
     * Danh mục trống (luồng 5a): {@code empty=true}, không có dòng và tỷ lệ để trống.
     */
    public record ApartmentStatsView(String criterion, String viewedAt, long total,
                                     boolean empty, List<Row> rows) {
    }
}
