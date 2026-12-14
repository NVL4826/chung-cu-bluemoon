package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.ExtendTemporaryResidenceRequest;
import com.bluemoon.apartment.api.request.PopulationChangeRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.PopulationChangeResponse;
import com.bluemoon.apartment.application.service.PopulationChangeService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * UC009: chỉ ghi nhận và tra cứu biến động. Biến động có hiệu lực ngay, không có endpoint
 * duyệt/từ chối/sửa/xoá theo SRS NV01.
 */
@RestController
@RequestMapping("/api/v1/population-changes")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class PopulationChangeController {
    private final PopulationChangeService changes;

    public PopulationChangeController(PopulationChangeService changes) {
        this.changes = changes;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<PopulationChangeResponse>> create(
            @Valid @RequestBody PopulationChangeRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Population change recorded successfully",
                        changes.create(request)));
    }

    /** UC009 luồng 4e: gia hạn đợt tạm trú đang mở trong cửa sổ 15 ngày trước khi kết thúc. */
    @PostMapping("/extend-temporary-residence")
    public ResponseEntity<ApiResponse<PopulationChangeResponse>> extendTemporaryResidence(
            @Valid @RequestBody ExtendTemporaryResidenceRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Temporary residence extended successfully",
                changes.extendTemporaryResidence(request)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<PopulationChangeResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Population change retrieved successfully",
                changes.getById(id)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Page<PopulationChangeResponse>>> listAll(Pageable pageable) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Population changes retrieved successfully",
                changes.listAll(pageable)));
    }

    @GetMapping("/resident/{residentId}")
    public ResponseEntity<ApiResponse<List<PopulationChangeResponse>>> listByResident(
            @PathVariable Integer residentId) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Population changes retrieved successfully",
                changes.listByResident(residentId)));
    }

    @GetMapping("/household/{householdId}")
    public ResponseEntity<ApiResponse<List<PopulationChangeResponse>>> listByHousehold(
            @PathVariable Integer householdId) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Population changes retrieved successfully",
                changes.listByHousehold(householdId)));
    }
}
