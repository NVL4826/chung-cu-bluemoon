package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.ResidentRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.ResidentResponse;
import com.bluemoon.apartment.application.service.ResidentService;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/residents")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class ResidentController {
    private final ResidentService residents;

    public ResidentController(ResidentService residents) {
        this.residents = residents;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<ResidentResponse>> create(@Valid @RequestBody ResidentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Resident created successfully", residents.create(request)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<ResidentResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Resident retrieved successfully", residents.getById(id)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Page<ResidentResponse>>> listAll(
            Pageable pageable,
            @RequestParam(required = false) String apartmentNumber,
            @RequestParam(required = false) String name,
            @RequestParam(required = false) String phone,
            @RequestParam(required = false) String scope,
            @RequestParam(required = false) com.bluemoon.apartment.domain.vocabulary.ResidencyStatus residencyStatus) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Residents retrieved successfully",
                residents.searchResidents(apartmentNumber, name, phone, scope, residencyStatus, pageable)));
    }

    /** UC002: chi tiết cư dân kèm khối hộ cư trú và lịch sử biến động có phân trang. */
    @GetMapping("/{id}/detail")
    public ResponseEntity<ApiResponse<com.bluemoon.apartment.api.response.ResidentDetailResponse>> getDetail(
            @PathVariable Integer id, Pageable pageable) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Resident retrieved successfully",
                residents.getDetail(id, pageable)));
    }

    @GetMapping("/household/{householdId}")
    public ResponseEntity<ApiResponse<List<ResidentResponse>>> listByHousehold(@PathVariable Integer householdId) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Residents retrieved successfully", residents.listByHousehold(householdId)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<ResidentResponse>> update(@PathVariable Integer id,
                                                                @Valid @RequestBody ResidentRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Resident updated successfully", residents.update(id, request)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Integer id) {
        residents.delete(id);
        return ResponseEntity.ok(new ApiResponse<>(true, "Resident deleted successfully", null));
    }

    @GetMapping("/search")
    public ResponseEntity<ApiResponse<List<ResidentResponse>>> search(@RequestParam String keyword) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Search results", residents.search(keyword)));
    }
}
