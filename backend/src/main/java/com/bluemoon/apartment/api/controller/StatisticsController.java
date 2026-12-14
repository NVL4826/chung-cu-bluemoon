package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.Nv07Stats;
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

/** SRS NV07/UC057-UC062: truy vấn và thống kê chỉ dành cho Ban quản trị. */
@RestController
@RequestMapping("/api/v1/statistics")
@PreAuthorize("hasRole('ADMIN')")
public class StatisticsController {
    private final StatisticsService statistics;

    public StatisticsController(StatisticsService statistics) {
        this.statistics = statistics;
    }

    /** UC057 */
    @GetMapping("/fee-batches/{batchId}/households")
    public ResponseEntity<ApiResponse<Nv07Stats.HouseholdQueryView>> householdQuery(
            @PathVariable Integer batchId,
            @RequestParam(required = false) Integer householdId,
            @RequestParam(required = false) Integer feeTypeId,
            @RequestParam(required = false) String status) {
        return ResponseEntity.ok(ApiResponse.ok(
                statistics.householdQuery(batchId, householdId, feeTypeId, status)));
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

    /** UC062 */
    @GetMapping("/fee-batches/{batchId}/overdue-households")
    public ResponseEntity<ApiResponse<Nv07Stats.OverdueView>> overdueList(
            @PathVariable Integer batchId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate cutoffDate,
            @RequestParam(defaultValue = "false") boolean overdueOnly,
            @RequestParam(required = false) Integer householdId,
            @RequestParam(required = false) Integer feeTypeId) {
        return ResponseEntity.ok(ApiResponse.ok(
                statistics.overdueList(batchId, cutoffDate, overdueOnly, householdId, feeTypeId)));
    }
}
