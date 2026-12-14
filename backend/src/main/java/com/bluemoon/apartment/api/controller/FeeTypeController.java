package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.FeeTypeRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.FeeTypeResponse;
import com.bluemoon.apartment.application.service.FeeTypeService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/fee-types")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class FeeTypeController {
    private final FeeTypeService feeTypes;

    public FeeTypeController(FeeTypeService feeTypes) {
        this.feeTypes = feeTypes;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<FeeTypeResponse>> create(@Valid @RequestBody FeeTypeRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Fee type created successfully", feeTypes.create(request)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<FeeTypeResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee type retrieved successfully", feeTypes.getById(id)));
    }

    /** UC026: lọc theo tên/cách tính/trạng thái áp dụng. */
    @GetMapping
    public ResponseEntity<ApiResponse<Page<FeeTypeResponse>>> listAll(
            Pageable pageable,
            @org.springframework.web.bind.annotation.RequestParam(required = false) String name,
            @org.springframework.web.bind.annotation.RequestParam(required = false)
                    com.bluemoon.apartment.domain.vocabulary.FeeCalculationType calculationType,
            @org.springframework.web.bind.annotation.RequestParam(required = false) Boolean active) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee types retrieved successfully",
                feeTypes.search(name, calculationType, active, pageable)));
    }

    /** UC026: chi tiết kèm danh sách Đợt thu đã dùng loại này. */
    @GetMapping("/{id}/detail")
    public ResponseEntity<ApiResponse<com.bluemoon.apartment.api.response.FeeTypeDetailResponse>> getDetail(
            @PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee type retrieved successfully", feeTypes.getDetail(id)));
    }

    @GetMapping("/active")
    public ResponseEntity<ApiResponse<List<FeeTypeResponse>>> listActive() {
        return ResponseEntity.ok(new ApiResponse<>(true, "Active fee types retrieved successfully", feeTypes.listActive()));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<FeeTypeResponse>> update(@PathVariable Integer id,
                                                               @Valid @RequestBody FeeTypeRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee type updated successfully", feeTypes.update(id, request)));
    }

    @PostMapping("/{id}/stop-applying")
    public ResponseEntity<ApiResponse<FeeTypeResponse>> stopApplying(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee type stopped successfully", feeTypes.stopApplying(id)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Integer id) {
        feeTypes.delete(id);
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee type deleted successfully", null));
    }
}
