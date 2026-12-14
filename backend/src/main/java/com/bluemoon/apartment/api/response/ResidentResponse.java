package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import com.bluemoon.apartment.domain.vocabulary.ResidencyStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record ResidentResponse(
        Integer id,
        Integer householdId,
        String householdCode,
        String fullName,
        LocalDate dateOfBirth,
        Gender gender,
        String idCardNumber,
        RelationshipType relationshipWithOwner,
        Boolean isOwner,
        String phoneNumber,
        String email,
        LocalDateTime createdAt,
        // UC001/UC002: trạng thái cư trú suy từ biến động gần nhất; ngày kết thúc dự kiến với tạm trú/tạm vắng.
        ResidencyStatus residencyStatus,
        LocalDate expectedEndDate,
        // Số căn hiện tại (đang cư trú) hoặc của hộ gần nhất (đã kết thúc cư trú).
        String apartmentNumber,
        // Chủ hộ/Thành viên tại hộ hiện tại; null với cư dân đã kết thúc cư trú.
        String householdRole,
        // C2: phiên bản hiện tại để gửi lại ở các request cập nhật (expectedVersion).
        Integer version) {

    /** Tương thích bản ghi cũ (chưa có dữ liệu cư trú). */
    public ResidentResponse(Integer id, Integer householdId, String householdCode, String fullName,
                            LocalDate dateOfBirth, Gender gender, String idCardNumber,
                            RelationshipType relationshipWithOwner, Boolean isOwner, String phoneNumber,
                            String email, LocalDateTime createdAt) {
        this(id, householdId, householdCode, fullName, dateOfBirth, gender, idCardNumber,
                relationshipWithOwner, isOwner, phoneNumber, email, createdAt, null, null, null, null, null);
    }
}
