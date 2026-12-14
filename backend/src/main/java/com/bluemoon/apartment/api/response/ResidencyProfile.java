package com.bluemoon.apartment.api.response;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalDateTime;
import java.util.List;

/** Hồ sơ thông tin cư trú cung cấp cho cơ quan chức năng (SRS NV01/UC015) — bản xem trước. */
public record ResidencyProfile(
        String scope,
        String scopeLabel,
        LocalDate fromDate,
        LocalDate toDate,
        LocalDateTime createdAt,
        String createdBy,
        String agencyName,
        String documentNumber,
        long apartmentCount,
        long householdCount,
        long memberRowCount,
        long distinctResidentCount,
        List<ApartmentBlock> apartments) {

    public record ApartmentBlock(
            Integer apartmentId,
            String code,
            String apartmentNumber,
            Double areaM2,
            Integer floor,
            String type,
            String statusAtEnd,
            List<OwnerRow> owners,
            List<HouseholdBlock> households) {
    }

    public record OwnerRow(
            String ownerType,
            String name,
            String phoneNumber,
            String email,
            LocalDate startDate,
            LocalDate endDate,
            String endReason,
            String createdBy,
            boolean effectiveAtEnd) {
    }

    public record HouseholdBlock(
            Integer householdId,
            String apartmentNumber,
            String statusAtEnd,
            LocalDateTime startDate,
            LocalDate endDate,
            String headName,
            String phoneNumber,
            String email,
            List<MemberRow> members) {
    }

    public record MemberRow(
            Integer residentId,
            String fullName,
            Integer birthYear,
            String gender,
            String phoneNumber,
            String email,
            LocalDate joinedAt,
            boolean head,
            String statusAtEnd,
            LocalDate plannedEndDate,
            String departureChange,
            LocalDate departureDate,
            List<ChangeRow> changes,
            // C3 (UC015): ngày bắt đầu đợt tạm trú/tạm vắng đang mở tại cuối kỳ (null khi không có đợt mở).
            LocalDate currentTemporaryStart) {

        public MemberRow(Integer residentId, String fullName, Integer birthYear, String gender,
                         String phoneNumber, String email, LocalDate joinedAt, boolean head,
                         String statusAtEnd, LocalDate plannedEndDate, String departureChange,
                         LocalDate departureDate, List<ChangeRow> changes) {
            this(residentId, fullName, birthYear, gender, phoneNumber, email, joinedAt, head, statusAtEnd,
                    plannedEndDate, departureChange, departureDate, changes, null);
        }
    }

    public record ChangeRow(
            String changeType,
            LocalDate startDate,
            LocalDate endDate,
            String reason,
            String createdBy) {

        public ChangeRow(String changeType, LocalDate startDate, LocalDate endDate, String reason) {
            this(changeType, startDate, endDate, reason, null);
        }
    }
}
