package com.bluemoon.apartment.api.response;

import java.time.LocalDate;
import java.util.List;

/**
 * Kết quả truy vấn/thống kê NV07 (UC057-UC062). Mọi response đều mang "Dữ liệu tại thời điểm xem"
 * dạng ngày-giờ tới phút; tiền hiển thị đồng nguyên.
 */
public final class Nv07Stats {
    private Nv07Stats() {
    }

    public record HouseholdRow(Integer householdId, String apartmentNumber, String headName,
                               long requiredVnd, long paidVnd, long outstandingVnd, String status) {
    }

    public record ItemRow(Integer feeTypeId, String feeTypeName, long requiredVnd, long paidVnd,
                          long outstandingVnd, LocalDate dueDate, boolean voided, boolean replaced) {

        public ItemRow(Integer feeTypeId, String feeTypeName, long requiredVnd, long paidVnd,
                       long outstandingVnd, LocalDate dueDate, boolean voided) {
            this(feeTypeId, feeTypeName, requiredVnd, paidVnd, outstandingVnd, dueDate, voided, voided);
        }
    }

    public record HouseholdDetail(Integer householdId, String apartmentNumber, String headName,
                                  long requiredVnd, long paidVnd, long outstandingVnd, String status,
                                  List<ItemRow> items) {
    }

    /** UC057: hai tổng cấp đợt ("không lọc") và tổng theo danh sách đang hiển thị. */
    public record HouseholdQueryView(String viewedAt, Integer feeBatchId, String feeBatchName,
                                     long batchRequiredVnd, long batchPaidVnd, long batchOutstandingVnd,
                                     long listedRequiredVnd, long listedPaidVnd, long listedOutstandingVnd,
                                     List<HouseholdRow> rows, HouseholdDetail detail) {
    }

    public record TypeRow(Integer feeTypeId, String feeTypeName, long requiredVnd, long paidVnd,
                          long outstandingVnd, long householdsWithFee, long householdsPaid) {
    }

    public record TypeSummaryView(String viewedAt, Integer feeBatchId, String feeBatchName,
                                  List<TypeRow> rows, long totalRequiredVnd, long totalPaidVnd,
                                  long totalOutstandingVnd) {
    }

    public record HouseholdCountView(String viewedAt, Integer feeBatchId, String feeBatchName,
                                     LocalDate cutoffDate, long totalHouseholds, long paidAll,
                                     long unpaidAll, long unpaidOverdue, long unpaidNotOverdue) {
    }

    /** UC060 bước 2: một Đợt đóng góp để chọn (đợt mở quá hạn kết thúc hiển thị đã đóng hết thời gian). */
    public record DonationCampaignOption(Integer campaignId, String campaignName, String donationTypeName,
                                         LocalDate startDate, LocalDate endDate,
                                         String displayStatus, boolean closedByTime) {
    }

    public record DonationLine(Integer donationId, Integer householdId, String apartmentNumber, String headName,
                               long amountVnd, LocalDate donationDate,
                               // UC060/C3: thời điểm ghi nhận đã nộp thực tế (PaymentRecord); null = chỉ có ngày nộp khai báo.
                               java.time.LocalDateTime recordedAt) {

        public DonationLine(Integer donationId, Integer householdId, String apartmentNumber, String headName,
                            long amountVnd, LocalDate donationDate) {
            this(donationId, householdId, apartmentNumber, headName, amountVnd, donationDate, null);
        }
    }

    public record DonationStatsView(String viewedAt, Integer campaignId, String campaignName,
                                    String campaignStatus, String donationTypeName,
                                    LocalDate startDate, LocalDate endDate, Double targetAmount,
                                    long donatedTotalVnd, long donatingHouseholds,
                                    long registeredUnpaidHouseholds, String achievement,
                                    List<DonationLine> lines) {
    }

    public record TypeCount(String type, long count) {
    }

    public record ParkingStatsView(String viewedAt, long totalVehicles, List<TypeCount> byType,
                                   long householdsWithVehicles, String message) {

        public ParkingStatsView(String viewedAt, long totalVehicles, List<TypeCount> byType,
                                long householdsWithVehicles) {
            this(viewedAt, totalVehicles, byType, householdsWithVehicles, null);
        }
    }

    /** UC061 đào xuống: hộ đang sinh sống có phương tiện đang gửi, kèm số xe từng loại và tổng của hộ. */
    public record ParkingHouseholdRow(Integer householdId, String apartmentNumber, String headName,
                                      long motorbikeCount, long carCount, long totalCount) {
    }

    public record ParkingHouseholdsView(String viewedAt, String vehicleType, String message,
                                        List<ParkingHouseholdRow> households) {
    }

    public record OverdueHousehold(Integer householdId, String apartmentNumber, String headName,
                                   long outstandingVnd, List<ItemRow> items) {
    }

    public record OverdueView(String viewedAt, Integer feeBatchId, String feeBatchName, LocalDate cutoffDate,
                              boolean overdueOnly, Integer householdFilter, Integer feeTypeFilter,
                              long totalOutstandingVnd, long householdCount,
                              List<OverdueHousehold> households) {
    }
}
