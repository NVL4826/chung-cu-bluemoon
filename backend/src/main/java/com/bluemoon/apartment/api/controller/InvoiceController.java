package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.CancelInvoiceRequest;
import com.bluemoon.apartment.api.request.CreateInvoiceRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.InvoiceCandidateRow;
import com.bluemoon.apartment.api.response.InvoiceResponse;
import com.bluemoon.apartment.application.service.InvoiceService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/invoices")
public class InvoiceController {
    private final InvoiceService invoices;

    public InvoiceController(InvoiceService invoices) {
        this.invoices = invoices;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<InvoiceResponse>> create(@Valid @RequestBody CreateInvoiceRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Invoice created successfully", invoices.create(request)));
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<InvoiceResponse>> cancel(@PathVariable Integer id,
                                                               @Valid @RequestBody CancelInvoiceRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Invoice cancelled successfully", invoices.cancel(id, request)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<InvoiceResponse>>> list(
            @RequestParam(required = false) Integer feeBatchId,
            @RequestParam(required = false) Integer householdId,
            @RequestParam(required = false) com.bluemoon.apartment.domain.vocabulary.InvoiceStatus status) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Invoices retrieved successfully",
                invoices.list(feeBatchId, householdId, status)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<InvoiceResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Invoice retrieved successfully", invoices.getById(id)));
    }

    /** UC039 bước 2: hộ ứng viên lập hoá đơn trong đợt kèm khả năng (a)/(b)/(c). */
    @GetMapping("/fee-batch/{feeBatchId}/candidates")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<java.util.List<InvoiceCandidateRow>>> listCandidates(
            @PathVariable Integer feeBatchId,
            @RequestParam(required = false) String apartmentNumber,
            @RequestParam(required = false) String headName) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Invoice candidates retrieved successfully",
                invoices.listCandidates(feeBatchId, apartmentNumber, headName)));
    }

    /** UC040 luồng 2a: Khoản chưa lập hoá đơn + Đóng góp của chính hộ (cư dân, chưa chọn hoá đơn). */
    @GetMapping("/my-overview")
    public ResponseEntity<ApiResponse<com.bluemoon.apartment.api.response.InvoiceHouseholdOverviewResponse>> myOverview() {
        return ResponseEntity.ok(new ApiResponse<>(true, "Household overview retrieved successfully", invoices.myOverview()));
    }

    @GetMapping("/household/{householdId}")
    public ResponseEntity<ApiResponse<List<InvoiceResponse>>> listByHousehold(@PathVariable Integer householdId) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Invoices retrieved successfully",
                invoices.listByHousehold(householdId)));
    }
}
