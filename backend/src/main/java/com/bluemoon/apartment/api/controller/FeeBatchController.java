package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.CreateFeeBatchRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.FeeBatchPreviewResponse;
import com.bluemoon.apartment.api.response.FeeBatchResponse;
import com.bluemoon.apartment.api.response.HouseholdPaymentStatus;
import com.bluemoon.apartment.application.service.FeeBatchService;
import com.bluemoon.apartment.application.service.HouseholdPaymentStatusService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/fee-batches")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class FeeBatchController {
    private final FeeBatchService batches;
    private final HouseholdPaymentStatusService paymentStatus;

    public FeeBatchController(FeeBatchService batches, HouseholdPaymentStatusService paymentStatus) {
        this.batches = batches;
        this.paymentStatus = paymentStatus;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<FeeBatchResponse>> createDraft(@Valid @RequestBody CreateFeeBatchRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Fee batch created successfully", batches.createDraft(request)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<FeeBatchResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee batch retrieved successfully", batches.getById(id)));
    }

    /** UC032: lọc theo kỳ thu MM/YYYY, trạng thái và khoảng hạn nộp (khi có tham số lọc). */
    @GetMapping
    public ResponseEntity<ApiResponse<List<FeeBatchResponse>>> list(
            @RequestParam(required = false) String period,
            @RequestParam(required = false) com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus status,
            @RequestParam(required = false)
            @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE)
                    java.time.LocalDate dueFrom,
            @RequestParam(required = false)
            @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE)
                    java.time.LocalDate dueTo) {
        boolean filtered = period != null || status != null || dueFrom != null || dueTo != null;
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee batches retrieved successfully",
                filtered ? batches.listFiltered(period, status, dueFrom, dueTo) : batches.list()));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<FeeBatchResponse>> updateDraft(@PathVariable Integer id,
                                                                     @Valid @RequestBody CreateFeeBatchRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee batch updated successfully", batches.updateDraft(id, request)));
    }

    @GetMapping("/{id}/preview")
    public ResponseEntity<ApiResponse<FeeBatchPreviewResponse>> preview(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee batch preview retrieved successfully", batches.preview(id)));
    }

    @PostMapping("/{id}/issue")
    public ResponseEntity<ApiResponse<FeeBatchResponse>> issue(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee batch issued successfully", batches.issue(id)));
    }

    @PostMapping("/{id}/close")
    public ResponseEntity<ApiResponse<FeeBatchResponse>> close(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee batch closed successfully", batches.close(id)));
    }

    @PostMapping("/{id}/cancel-draft")
    public ResponseEntity<ApiResponse<FeeBatchResponse>> cancelDraft(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee batch draft cancelled successfully", batches.cancelDraft(id)));
    }

    @PostMapping("/{id}/replace")
    public ResponseEntity<ApiResponse<FeeBatchResponse>> replace(@PathVariable Integer id) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Fee batch replacement created successfully", batches.replace(id)));
    }

    /** UC045: bảng tình trạng nộp theo hộ trong đợt, lọc tùy chọn số căn/chủ hộ snapshot và tình trạng tổng hợp. */
    @GetMapping("/{id}/household-payment-status")
    public ResponseEntity<ApiResponse<HouseholdPaymentStatus.View>> householdPaymentStatus(
            @PathVariable Integer id,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Household payment status retrieved successfully",
                paymentStatus.list(id, keyword, status)));
    }

    /** UC045: chi tiết hộ trong đợt — từng Khoản thu, ghi nhận hiệu lực gần nhất, QR chưa chốt, lịch sử đã huỷ. */
    @GetMapping("/{id}/household-payment-status/{householdId}")
    public ResponseEntity<ApiResponse<HouseholdPaymentStatus.Detail>> householdPaymentStatusDetail(
            @PathVariable Integer id, @PathVariable Integer householdId) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Household payment status detail retrieved successfully",
                paymentStatus.detail(id, householdId)));
    }
}
