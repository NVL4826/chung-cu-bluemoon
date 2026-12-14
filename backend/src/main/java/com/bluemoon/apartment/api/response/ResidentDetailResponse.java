package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import org.springframework.data.domain.Page;

import java.util.List;

/** UC002: chi tiết cư dân — hồ sơ cá nhân, khối Hộ cư trú và toàn bộ lịch sử biến động có phân trang. */
public record ResidentDetailResponse(
        ResidentResponse resident,
        Integer householdId,
        String householdCode,
        String apartmentNumber,
        HouseholdStatus householdStatus,
        // true: hộ hiện tại (đang cư trú); false: hộ gần nhất (đã kết thúc cư trú).
        boolean householdIsCurrent,
        // Chủ hộ đang hiệu lực, hoặc chủ hộ cuối cùng khi hộ cư trú đã kết thúc.
        String headName,
        // Chủ hộ/Thành viên với cư dân đang cư trú; null khi đã kết thúc cư trú.
        String householdRole,
        Page<PopulationChangeResponse> history) {
}
