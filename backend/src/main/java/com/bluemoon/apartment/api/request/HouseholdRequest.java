package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.Gender;

import java.time.LocalDate;

/**
 * Biểu mẫu tạo hộ (SRS UC007). Cách chuẩn: chọn {@code apartmentId} của căn hộ trống, chọn chủ hộ
 * ban đầu là hồ sơ mới ({@code headFullName/headDateOfBirth/headGender}) hoặc hồ sơ đã có
 * ({@code headResidentId}), kèm ngày/lý do chuyển đến và liên lạc riêng của hộ.
 *
 * <p>Các trường {@code apartmentNumber/areaM2/address/ownerName/phoneNumber} giữ lại cho đường
 * tạo hộ kiểu cũ (dữ liệu trước khi có danh mục căn hộ); service kiểm tra riêng khi không có
 * {@code apartmentId}.
 */
public record HouseholdRequest(
        String householdCode,
        String apartmentNumber,
        Double areaM2,
        String address,
        String ownerName,
        String phoneNumber,
        Integer apartmentId,
        Integer headResidentId,
        String headFullName,
        LocalDate headDateOfBirth,
        Gender headGender,
        String headPhoneNumber,
        String headEmail,
        String contactPhoneNumber,
        String contactEmail,
        LocalDate moveInDate,
        String moveInReason) {

    /** Tương thích các lời gọi cũ theo biểu mẫu 6 trường. */
    public HouseholdRequest(String householdCode, String apartmentNumber, Double areaM2,
                            String address, String ownerName, String phoneNumber) {
        this(householdCode, apartmentNumber, areaM2, address, ownerName, phoneNumber,
                null, null, null, null, null, null, null, null, null, null, null);
    }
}
