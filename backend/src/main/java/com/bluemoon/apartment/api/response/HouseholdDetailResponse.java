package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import org.springframework.data.domain.Page;

import java.time.LocalDate;
import java.util.List;

/** UC006: chi tiết hộ — hồ sơ hộ + danh sách nhân khẩu có phân trang (đủ cho UC006, không kèm đóng góp/khoản thu). */
public record HouseholdDetailResponse(
        Integer id,
        String householdCode,
        String apartmentNumber,
        HouseholdStatus status,
        LocalDate endedDate,
        // Chủ hộ đang hiệu lực, hoặc chủ hộ cuối cùng với hộ đã kết thúc.
        String headName,
        boolean headIsCurrent,
        String contactPhoneNumber,
        String contactEmail,
        Page<HouseholdMemberView> members) {

    /** Một cư dân trong danh sách nhân khẩu của hộ (UC006 Mục 1.3). */
    public record HouseholdMemberView(
            ResidentResponse resident,
            // Biến động cư trú gần nhất trong phạm vi hộ này (hộ đang sinh sống).
            PopulationChangeResponse latestChangeInHousehold,
            // Biến động rời hộ lần gần nhất (hộ đã kết thúc): chuyển đi/mất/kết thúc tạm trú đợt ngoài hộ.
            PopulationChangeResponse leaveChange) {
    }
}
