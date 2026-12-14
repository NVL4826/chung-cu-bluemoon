package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.ApartmentRequest;
import com.bluemoon.apartment.api.request.EndOwnershipRequest;
import com.bluemoon.apartment.api.request.OwnershipRequest;
import com.bluemoon.apartment.api.request.ReplaceOwnershipRequest;
import com.bluemoon.apartment.api.response.ApartmentResponse;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.OwnershipResponse;
import com.bluemoon.apartment.application.service.ApartmentService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/apartments")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class ApartmentController {
    private final ApartmentService apartments;

    public ApartmentController(ApartmentService apartments) {
        this.apartments = apartments;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<ApartmentResponse>> create(@Valid @RequestBody ApartmentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Apartment created successfully", apartments.create(request)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<ApartmentResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Apartment retrieved successfully", apartments.getById(id)));
    }

    /** UC010: lọc số căn/mã căn hộ/tầng/loại/khoảng diện tích nửa mở/chủ sở hữu/trạng thái trống-đang ở. */
    @GetMapping
    public ResponseEntity<ApiResponse<Page<ApartmentResponse>>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String apartmentNumber,
            @RequestParam(required = false) String code,
            @RequestParam(required = false) Integer floor,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) Double areaFrom,
            @RequestParam(required = false) Double areaTo,
            @RequestParam(required = false) String ownerName,
            @RequestParam(required = false) Boolean occupied,
            @RequestParam(required = false) String sort) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Apartments retrieved successfully",
                apartments.list(page, size, apartmentNumber, code, floor, type, areaFrom, areaTo, ownerName, occupied, sort)));
    }

    /** UC011: chi tiết căn hộ với khối hộ đang sinh sống và lịch sử sở hữu phân trang. */
    @GetMapping("/{id}/detail")
    public ResponseEntity<ApiResponse<com.bluemoon.apartment.api.response.ApartmentDetailResponse>> getDetail(
            @PathVariable Integer id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Apartment retrieved successfully",
                apartments.getDetail(id, page, size)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<ApartmentResponse>> update(@PathVariable Integer id,
                                                                 @Valid @RequestBody ApartmentRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Apartment updated successfully", apartments.update(id, request)));
    }

    @PostMapping("/{id}/owners")
    public ResponseEntity<ApiResponse<OwnershipResponse>> addOwnership(@PathVariable Integer id,
                                                                       @Valid @RequestBody OwnershipRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Ownership created successfully", apartments.addOwnership(id, request)));
    }

    @PutMapping("/{id}/owners/{ownershipId}")
    public ResponseEntity<ApiResponse<OwnershipResponse>> updateOwnership(@PathVariable Integer id,
                                                                          @PathVariable Integer ownershipId,
                                                                          @Valid @RequestBody OwnershipRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Ownership updated successfully",
                apartments.updateOwnership(id, ownershipId, request)));
    }

    @PostMapping("/{id}/owners/{ownershipId}/end")
    public ResponseEntity<ApiResponse<OwnershipResponse>> endOwnership(@PathVariable Integer id,
                                                                       @PathVariable Integer ownershipId,
                                                                       @Valid @RequestBody EndOwnershipRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Ownership ended successfully",
                apartments.endOwnership(id, ownershipId, request)));
    }

    @PostMapping("/{id}/owners/{ownershipId}/replace")
    public ResponseEntity<ApiResponse<OwnershipResponse>> replaceOwnership(@PathVariable Integer id,
                                                                           @PathVariable Integer ownershipId,
                                                                           @Valid @RequestBody ReplaceOwnershipRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Ownership replaced successfully",
                        apartments.replaceOwnership(id, ownershipId, request)));
    }
}
