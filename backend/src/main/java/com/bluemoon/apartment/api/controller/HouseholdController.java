package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.ChangeHeadRequest;
import com.bluemoon.apartment.api.request.EndHouseholdRequest;
import com.bluemoon.apartment.api.request.HouseholdRequest;
import com.bluemoon.apartment.api.request.UpdateHouseholdContactRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.HouseholdResponse;
import com.bluemoon.apartment.application.service.HouseholdService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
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
@RequestMapping("/api/v1/households")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class HouseholdController {
    private final HouseholdService households;

    public HouseholdController(HouseholdService households) {
        this.households = households;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<HouseholdResponse>> create(@Valid @RequestBody HouseholdRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Household created successfully", households.create(request)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<HouseholdResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Household retrieved successfully", households.getById(id)));
    }

    @GetMapping("/code/{code}")
    public ResponseEntity<ApiResponse<HouseholdResponse>> getByCode(@PathVariable String code) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Household retrieved successfully", households.getByCode(code)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Page<HouseholdResponse>>> listAll(
            Pageable pageable,
            @RequestParam(value = "keyword", required = false) String keyword,
            @RequestParam(value = "apartmentNumber", required = false) String apartmentNumber,
            @RequestParam(value = "headName", required = false) String headName,
            @RequestParam(value = "status", required = false) String status) {
        if (keyword != null && !keyword.trim().isEmpty()) {
            List<HouseholdResponse> results = households.search(keyword);
            int start = (int) pageable.getOffset();
            int end = Math.min(start + pageable.getPageSize(), results.size());
            List<HouseholdResponse> content = start >= results.size() ? List.of() : results.subList(start, end);
            Page<HouseholdResponse> page = new PageImpl<>(content, pageable, results.size());
            return ResponseEntity.ok(new ApiResponse<>(true, "Households retrieved successfully", page));
        }
        return ResponseEntity.ok(new ApiResponse<>(true, "Households retrieved successfully",
                households.listHouseholds(apartmentNumber, headName, status, pageable)));
    }

    /** UC006: chi tiết hộ với danh sách nhân khẩu có phân trang. */
    @GetMapping("/{id}/detail")
    public ResponseEntity<ApiResponse<com.bluemoon.apartment.api.response.HouseholdDetailResponse>> getDetail(
            @PathVariable Integer id, Pageable pageable) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Household retrieved successfully",
                households.getDetail(id, pageable)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<HouseholdResponse>> update(
            @PathVariable Integer id, @RequestBody UpdateHouseholdContactRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Household updated successfully",
                households.update(id, request)));
    }

    @PostMapping("/{id}/head")
    public ResponseEntity<ApiResponse<HouseholdResponse>> changeHead(
            @PathVariable Integer id, @Valid @RequestBody ChangeHeadRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Household head changed successfully",
                households.changeHead(id, request)));
    }

    @PostMapping("/{id}/end")
    public ResponseEntity<ApiResponse<HouseholdResponse>> end(@PathVariable Integer id,
                                                              @Valid @RequestBody EndHouseholdRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Household ended successfully", households.endHousehold(id, request)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Integer id) {
        households.delete(id);
        return ResponseEntity.ok(new ApiResponse<>(true, "Household deleted successfully", null));
    }

    @GetMapping("/search")
    public ResponseEntity<ApiResponse<List<HouseholdResponse>>> search(@RequestParam String keyword) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Search results", households.search(keyword)));
    }
}
