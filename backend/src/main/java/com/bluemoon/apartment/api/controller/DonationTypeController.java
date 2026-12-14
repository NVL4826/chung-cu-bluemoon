package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.DonationTypeRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.DonationTypeResponse;
import com.bluemoon.apartment.application.service.DonationTypeService;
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
@RequestMapping("/api/v1/donation-types")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class DonationTypeController {
    private final DonationTypeService types;

    public DonationTypeController(DonationTypeService types) {
        this.types = types;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<DonationTypeResponse>> create(@Valid @RequestBody DonationTypeRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Donation type created successfully", types.create(request)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<DonationTypeResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation type retrieved successfully", types.getById(id)));
    }

    /** UC029: chi tiết kèm danh sách Đợt đóng góp thuộc loại này. */
    @GetMapping("/{id}/detail")
    public ResponseEntity<ApiResponse<com.bluemoon.apartment.api.response.DonationTypeDetailResponse>> getDetail(
            @PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation type retrieved successfully", types.getDetail(id)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<DonationTypeResponse>>> search(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Boolean active) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation types retrieved successfully",
                types.search(keyword, active)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<DonationTypeResponse>> update(@PathVariable Integer id,
                                                                    @Valid @RequestBody DonationTypeRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation type updated successfully", types.update(id, request)));
    }

    @PostMapping("/{id}/stop-applying")
    public ResponseEntity<ApiResponse<DonationTypeResponse>> stopApplying(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation type stopped successfully", types.stopApplying(id)));
    }
}
