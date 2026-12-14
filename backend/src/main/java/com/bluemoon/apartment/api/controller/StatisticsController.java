package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.Nv01Stats;
import com.bluemoon.apartment.api.response.Nv07Stats;
import com.bluemoon.apartment.application.service.Nv01StatisticsService;
import com.bluemoon.apartment.application.service.StatisticsService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

/** SRS NV01/UC004+UC014 và NV07/UC057-UC062: truy vấn và thống kê chỉ dành cho Ban quản trị. */
@RestController
@RequestMapping("/api/v1/statistics")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class StatisticsController {
    private final StatisticsService statistics;
    private final Nv01StatisticsService nv01Statistics;

    public StatisticsController(StatisticsService statistics, Nv01StatisticsService nv01Statistics) {
        this.statistics = statistics;
        this.nv01Statistics = nv01Statistics;
    }

    /** UC004: thống kê nhân khẩu theo tiêu chí (độ tuổi/giới tính/trạng thái) và phạm vi trạng thái. */
    @GetMapping("/residents")
    public ResponseEntity<ApiResponse<Nv01Stats.ResidentStatsView>> residentStats(
            @RequestParam(required = false) String criterion,
            @RequestParam(required = false) String scope) {
        return ResponseEntity.ok(ApiResponse.ok(nv01Statistics.residentStats(criterion, scope)));
    }

    /** UC014: thống kê căn hộ theo tiêu chí (trạng thái/tầng/loại/diện tích) trên toàn bộ danh mục. */
    @GetMapping("/apartments")
    public ResponseEntity<ApiResponse<Nv01Stats.ApartmentStatsView>> apartmentStats(
            @RequestParam(required = false) String criterion) {
        return ResponseEntity.ok(ApiResponse.ok(nv01Statistics.apartmentStats(criterion)));
    }

    /** UC057 */
    @GetMapping("/fee-batches/{batchId}/households")
    public ResponseEntity<ApiResponse<Nv07Stats.HouseholdQueryView>> householdQuery(
            @PathVariable Integer batchId,
            @RequestParam(required = false) Integer householdId,
            @RequestParam(required = false) Integer feeTypeId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String apartmentNumber,
            @RequestParam(required = false) String headName) {
        return ResponseEntity.ok(ApiResponse.ok(
                statistics.householdQuery(batchId, householdId, feeTypeId, status, apartmentNumber, headName)));
    }

    /** UC058 */
    @GetMapping("/fee-batches/{batchId}/types")
    public ResponseEntity<ApiResponse<Nv07Stats.TypeSummaryView>> typeSummary(@PathVariable Integer batchId) {
        return ResponseEntity.ok(ApiResponse.ok(statistics.typeSummary(batchId)));
    }

    /** UC059 */
    @GetMapping("/fee-batches/{batchId}/household-counts")
    public ResponseEntity<ApiResponse<Nv07Stats.HouseholdCountView>> householdCounts(
            @PathVariable Integer batchId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate cutoffDate) {
        return ResponseEntity.ok(ApiResponse.ok(statistics.householdCounts(batchId, cutoffDate)));
    }

    /** UC060 */
    /** UC060 bước 2: danh sách Đợt đóng góp để chọn (lọc Loại/khoảng thời gian tùy chọn). */
    @GetMapping("/donation-campaigns")
    public ResponseEntity<ApiResponse<java.util.List<Nv07Stats.DonationCampaignOption>>> donationCampaignOptions(
            @RequestParam(required = false) Integer donationTypeId,
            @RequestParam(required = false) @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate from,
            @RequestParam(required = false) @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate to) {
        return ResponseEntity.ok(ApiResponse.ok(statistics.donationCampaignOptions(donationTypeId, from, to)));
    }

    @GetMapping("/donation-campaigns/{campaignId}")
    public ResponseEntity<ApiResponse<Nv07Stats.DonationStatsView>> donationStats(
            @PathVariable Integer campaignId,
            @RequestParam(defaultValue = "false") boolean includeLines) {
        return ResponseEntity.ok(ApiResponse.ok(statistics.donationStats(campaignId, includeLines)));
    }

    /** UC061 */
    @GetMapping("/parking")
    public ResponseEntity<ApiResponse<Nv07Stats.ParkingStatsView>> parkingStats() {
        return ResponseEntity.ok(ApiResponse.ok(statistics.parkingStats()));
    }

    /** UC061 đào xuống theo loại xe (MOTORBIKE/CAR) hoặc toàn bộ. */
    @GetMapping("/parking/households")
    public ResponseEntity<ApiResponse<Nv07Stats.ParkingHouseholdsView>> parkingHouseholds(
            @RequestParam(required = false) String vehicleType) {
        return ResponseEntity.ok(ApiResponse.ok(statistics.parkingHouseholds(vehicleType)));
    }

    /** UC062 */
    @GetMapping("/fee-batches/{batchId}/overdue-households")
    public ResponseEntity<ApiResponse<Nv07Stats.OverdueView>> overdueList(
            @PathVariable Integer batchId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate cutoffDate,
            @RequestParam(defaultValue = "false") boolean overdueOnly,
            @RequestParam(required = false) Integer householdId,
            @RequestParam(required = false) Integer feeTypeId,
            @RequestParam(required = false) Integer expectedVersion) {
        return ResponseEntity.ok(ApiResponse.ok(
                statistics.overdueList(batchId, cutoffDate, overdueOnly, householdId, feeTypeId, expectedVersion)));
    }
}
