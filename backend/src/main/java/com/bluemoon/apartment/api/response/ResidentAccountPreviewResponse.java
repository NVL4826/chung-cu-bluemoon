package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.Gender;

import java.time.LocalDate;

/** UC018: thông tin hồ sơ cư dân chỉ xem trước khi tạo tài khoản (kèm điều kiện đủ/không đủ). */
public record ResidentAccountPreviewResponse(
        Integer residentId,
        String fullName,
        LocalDate dateOfBirth,
        Gender gender,
        Integer householdId,
        String householdCode,
        String apartmentNumber,
        boolean residing,
        Integer ageYears,
        boolean eligible,
        String blockedReason) {
}
