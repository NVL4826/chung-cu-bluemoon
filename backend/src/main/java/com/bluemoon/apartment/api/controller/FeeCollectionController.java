package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.FeeCollectionRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.FeeBatchHouseholdBrief;
import com.bluemoon.apartment.api.response.FeeBatchHouseholdCollectionsView;
import com.bluemoon.apartment.api.response.FeeCollectionResponse;
import com.bluemoon.apartment.application.service.FeeCollectionService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

import java.time.YearMonth;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/fee-collections")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class FeeCollectionController {
    private final FeeCollectionService feeCollections;

    public FeeCollectionController(FeeCollectionService feeCollections) {
        this.feeCollections = feeCollections;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<FeeCollectionResponse>> create(@Valid @RequestBody FeeCollectionRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Fee collection created successfully", feeCollections.create(request)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<FeeCollectionResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee collection retrieved successfully", feeCollections.getById(id)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Page<FeeCollectionResponse>>> listAll(Pageable pageable) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee collections retrieved successfully", feeCollections.listAll(pageable)));
    }

    /** UC035 bước 2: hộ có Khoản thu trong đợt đã phát hành (lọc snapshot số căn/chủ hộ). */
    @GetMapping("/batch/{feeBatchId}/households")
    public ResponseEntity<ApiResponse<java.util.List<FeeBatchHouseholdBrief>>> listHouseholdsInBatch(
            @PathVariable Integer feeBatchId,
            @RequestParam(required = false) String apartmentNumber,
            @RequestParam(required = false) String headName) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee collections retrieved successfully",
                feeCollections.listHouseholdsInBatch(feeBatchId, apartmentNumber, headName)));
    }

    /** UC035 bước 4: Khoản thu của một hộ trong đợt (lọc loại khoản thu tùy chọn, tổng toàn đợt). */
    @GetMapping("/batch/{feeBatchId}/household/{householdId}")
    public ResponseEntity<ApiResponse<FeeBatchHouseholdCollectionsView>> listByBatchHousehold(
            @PathVariable Integer feeBatchId, @PathVariable Integer householdId,
            @RequestParam(required = false) Integer feeTypeId) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee collections retrieved successfully",
                feeCollections.listByBatchHousehold(feeBatchId, householdId, feeTypeId)));
    }

    @GetMapping("/household/{householdId}")
    public ResponseEntity<ApiResponse<List<FeeCollectionResponse>>> listByHousehold(@PathVariable Integer householdId) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee collections retrieved successfully", feeCollections.listByHousehold(householdId)));
    }

    @GetMapping("/household/{householdId}/unpaid")
    public ResponseEntity<ApiResponse<List<FeeCollectionResponse>>> listUnpaidByHousehold(@PathVariable Integer householdId) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Unpaid fee collections retrieved successfully", feeCollections.listUnpaidByHousehold(householdId)));
    }

    @GetMapping("/year-month/{yearMonth}")
    public ResponseEntity<ApiResponse<List<FeeCollectionResponse>>> listByMonth(
            @PathVariable @DateTimeFormat(pattern = "yyyy-MM") YearMonth yearMonth) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee collections retrieved successfully", feeCollections.listByMonth(yearMonth)));
    }

    @GetMapping("/year-month/{yearMonth}/paginated")
    public ResponseEntity<ApiResponse<Page<FeeCollectionResponse>>> listByMonthPaged(
            @PathVariable @DateTimeFormat(pattern = "yyyy-MM") YearMonth yearMonth, Pageable pageable) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee collections retrieved successfully", feeCollections.listByMonthPaged(yearMonth, pageable)));
    }

    @GetMapping("/year-month/{yearMonth}/unpaid")
    public ResponseEntity<ApiResponse<List<FeeCollectionResponse>>> listUnpaidByMonth(
            @PathVariable @DateTimeFormat(pattern = "yyyy-MM") YearMonth yearMonth) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Unpaid fee collections retrieved successfully", feeCollections.listUnpaidByMonth(yearMonth)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<FeeCollectionResponse>> update(@PathVariable Integer id,
                                                                     @Valid @RequestBody FeeCollectionRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee collection updated successfully", feeCollections.update(id, request)));
    }

    @PostMapping("/{id}/mark-as-paid")
    public ResponseEntity<ApiResponse<FeeCollectionResponse>> markPaid(@PathVariable Integer id,
                                                                       @RequestParam String collectedBy) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee collection marked as paid successfully", feeCollections.markPaid(id, collectedBy)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Integer id) {
        feeCollections.delete(id);
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee collection deleted successfully", null));
    }

    @GetMapping("/statistics/{yearMonth}")
    public ResponseEntity<ApiResponse<Map<String, Double>>> statsByMonth(
            @PathVariable @DateTimeFormat(pattern = "yyyy-MM") YearMonth yearMonth) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee collection statistics retrieved successfully", feeCollections.statsByMonth(yearMonth)));
    }
}
