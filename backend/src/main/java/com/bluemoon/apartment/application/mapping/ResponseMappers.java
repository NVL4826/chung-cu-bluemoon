package com.bluemoon.apartment.application.mapping;

import com.bluemoon.apartment.api.response.DonationResponse;
import com.bluemoon.apartment.api.response.FeeCollectionResponse;
import com.bluemoon.apartment.api.response.FeeTypeResponse;
import com.bluemoon.apartment.api.response.HistoryRecordResponse;
import com.bluemoon.apartment.api.response.PopulationChangeResponse;
import com.bluemoon.apartment.api.response.ResidentResponse;
import com.bluemoon.apartment.api.response.UserResponse;
import com.bluemoon.apartment.api.response.UtilityBillResponse;
import com.bluemoon.apartment.api.response.VehicleFeeResponse;
import com.bluemoon.apartment.api.response.VehicleResponse;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.HistoryRecord;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.UtilityBill;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.entity.VehicleFee;

/** Entity → API response conversions shared by several services. */
public final class ResponseMappers {
    private ResponseMappers() {
    }

    public static ResidentResponse toResidentResponse(Resident resident) {
        return new ResidentResponse(
                resident.getId(),
                resident.getHousehold().getId(),
                resident.getHousehold().getHouseholdCode(),
                resident.getFullName(),
                resident.getDateOfBirth(),
                resident.getGender(),
                resident.getIdCardNumber(),
                resident.getRelationshipWithOwner(),
                resident.getIsOwner(),
                resident.getPhoneNumber(),
                resident.getEmail(),
                resident.getCreatedAt(),
                null, null,
                resident.getHousehold() == null ? null : resident.getHousehold().getApartmentNumber(),
                null,
                resident.getVersion());
    }

    public static DonationResponse toDonationResponse(Donation donation) {
        return new DonationResponse(
                donation.getId(),
                donation.getHousehold().getId(),
                donation.getHousehold().getHouseholdCode(),
                donation.getHousehold().getApartmentNumber(),
                donation.getDonationCampaign().getId(),
                donation.getDonationCampaign().getName(),
                donation.getAmount(),
                donation.getDonationDate(),
                donation.getCreatedBy(),
                donation.getCreatedAt(),
                donation.getRegistrationStatus(),
                donation.getVersion(),
                null);
    }

    public static FeeCollectionResponse toFeeCollectionResponse(FeeCollection feeCollection) {
        return new FeeCollectionResponse(
                feeCollection.getId(),
                feeCollection.getHousehold().getId(),
                feeCollection.getHousehold().getHouseholdCode(),
                feeCollection.getHousehold().getApartmentNumber(),
                feeCollection.getFeeType().getId(),
                feeCollection.getFeeType().getName(),
                feeCollection.getYearMonth(),
                feeCollection.getAmount(),
                feeCollection.getIsPaid(),
                feeCollection.getPaidDate(),
                feeCollection.getPaidBy(),
                feeCollection.getCollectedBy(),
                feeCollection.getCreatedBy(),
                feeCollection.getCreatedAt(),
                feeCollection.getFeeBatch() == null ? null : feeCollection.getFeeBatch().getId(),
                feeCollection.getVoided(),
                Boolean.TRUE.equals(feeCollection.getVoided())
                        && feeCollection.getFeeBatch() != null
                        && feeCollection.getFeeBatch().getReplacedByBatchId() != null,
                feeCollection.getDueDate(),
                feeCollection.getSnapshotApartmentNumber(),
                feeCollection.getSnapshotHeadName(),
                feeCollection.getBasisDescription(),
                feeCollection.getFeeBatch() == null ? null : feeCollection.getFeeBatch().getName());
    }

    public static PopulationChangeResponse toPopulationChangeResponse(PopulationChange change) {
        return new PopulationChangeResponse(
                change.getId(),
                change.getResident().getId(),
                change.getResident().getFullName(),
                change.getHousehold().getId(),
                change.getHousehold().getHouseholdCode(),
                change.getChangeType(),
                change.getStartDate(),
                change.getEndDate(),
                change.getReason(),
                change.getDestinationAddress(),
                change.getSourceAddress(),
                change.getIsApproved(),
                change.getCreatedAt(),
                change.getHousehold() == null ? null : change.getHousehold().getApartmentNumber(),
                change.getCreatedBy(),
                change.getEndDate() == null ? null : change.getEndDate().plusDays(1));
    }

    public static FeeTypeResponse toFeeTypeResponse(FeeType feeType) {
        return new FeeTypeResponse(
                feeType.getId(),
                feeType.getName(),
                feeType.getDescription(),
                feeType.getCalculationType(),
                feeType.getActive(),
                feeType.getCreatedBy(),
                feeType.getCreatedAt(),
                feeType.getUpdatedAt(),
                feeType.getVersion());
    }

    public static UtilityBillResponse toUtilityBillResponse(UtilityBill bill) {
        return new UtilityBillResponse(
                bill.getId(),
                bill.getHousehold().getId(),
                bill.getMonthYear(),
                bill.getType(),
                bill.getAmount(),
                bill.getIsPaid(),
                bill.getPaidDate(),
                bill.getPaidBy(),
                bill.getCollectedBy(),
                bill.getCreatedBy(),
                bill.getCreatedAt(),
                bill.getHousehold() == null ? null : bill.getHousehold().getHouseholdCode(),
                bill.getHousehold() == null ? null : bill.getHousehold().getApartmentNumber());
    }

    public static VehicleResponse toVehicleResponse(Vehicle vehicle) {
        return new VehicleResponse(
                vehicle.getId(),
                vehicle.getHousehold().getId(),
                vehicle.getLicensePlate(),
                vehicle.getType(),
                vehicle.getRegisteredDate(),
                vehicle.getIsActive(),
                vehicle.getCreatedBy(),
                vehicle.getCreatedAt(),
                vehicle.getStatus(),
                vehicle.getStatusReason(),
                vehicle.getParkingSlot() == null ? null : vehicle.getParkingSlot().getId(),
                vehicle.getParkingSlot() == null ? null : vehicle.getParkingSlot().getCode(),
                vehicle.getHousehold() == null ? null : vehicle.getHousehold().getApartmentNumber(),
                vehicle.getHousehold() == null ? null : vehicle.getHousehold().getOwnerName(),
                vehicle.getHousehold() != null
                        && vehicle.getHousehold().getStatus()
                                == com.bluemoon.apartment.domain.vocabulary.HouseholdStatus.ENDED,
                vehicle.getStatusChangedAt(),
                vehicle.getVersion(),
                null);
    }

    public static VehicleFeeResponse toVehicleFeeResponse(VehicleFee fee) {
        return new VehicleFeeResponse(
                fee.getId(),
                fee.getVehicle().getId(),
                fee.getMonthYear(),
                fee.getAmount(),
                fee.getIsPaid(),
                fee.getPaidDate(),
                fee.getPaidBy(),
                fee.getCollectedBy(),
                fee.getCreatedBy(),
                fee.getCreatedAt(),
                fee.getTicketType() == null ? null : fee.getTicketType().name(),
                fee.getValidFrom() == null ? null : fee.getValidFrom().toString(),
                fee.getValidTo() == null ? null : fee.getValidTo().toString(),
                fee.getDay() == null ? null : fee.getDay().toString());
    }

    public static UserResponse toUserResponse(AppUser user) {
        return new UserResponse(
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getName(),
                user.getRoles(),
                user.getCreatedAt(),
                user.getUpdatedAt(),
                user.getLastLoginAt(),
                user.getStatus(),
                user.getSource(),
                user.getMustChangePassword(),
                user.getPhoneNumber(),
                user.getResident() == null ? null : user.getResident().getId(),
                user.getResident() == null ? null : user.getResident().getFullName(),
                user.getResident() == null || user.getResident().getHousehold() == null ? null
                        : user.getResident().getHousehold().getApartmentNumber(),
                user.getPasswordInvalidated(),
                user.getStatus() == com.bluemoon.apartment.domain.vocabulary.AccountStatus.CANCELLED
                        && user.getUsername() != null && user.getUsername().contains("~"),
                user.getVersion(),
                user.getActivatedAt(),
                lockKindOf(user), user.getDeclaredBirthYear(), user.getDeclaredApartmentNumber());
    }

    /** C3 (UC020): phân biệt bị khoá do BQT với bị giới hạn/vô hiệu do sai liên tiếp. */
    private static String lockKindOf(AppUser user) {
        if (Boolean.TRUE.equals(user.getPasswordInvalidated())) {
            return "PASSWORD_INVALIDATED";
        }
        if (user.getStatus() == com.bluemoon.apartment.domain.vocabulary.AccountStatus.LOCKED) {
            return "ADMIN_LOCKED";
        }
        if (user.getLockedUntil() != null && user.getLockedUntil().isAfter(java.time.LocalDateTime.now())) {
            return "TEMPORARY_LOCKOUT";
        }
        return null;
    }

    public static HistoryRecordResponse toHistoryRecordResponse(HistoryRecord record) {
        return new HistoryRecordResponse(
                record.getId(),
                record.getEntityType(),
                record.getEntityId(),
                record.getActionType(),
                record.getTimestamp(),
                record.getPerformedBy(),
                record.getDetails());
    }
}
