package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.PopulationChangeRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.PopulationChangeResponse;
import com.bluemoon.apartment.application.service.PopulationChangeService;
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
@RequestMapping("/api/v1/population-changes")
@PreAuthorize("hasRole('ADMIN')")
public class PopulationChangeController {
    private final PopulationChangeService changes;

    public PopulationChangeController(PopulationChangeService changes) {
        this.changes = changes;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<PopulationChangeResponse>> create(@Valid @RequestBody PopulationChangeRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Population change created successfully", changes.create(request)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<PopulationChangeResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Population change retrieved successfully", changes.getById(id)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Page<PopulationChangeResponse>>> listAll(Pageable pageable) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Population changes retrieved successfully", changes.listAll(pageable)));
    }

    @GetMapping("/resident/{residentId}")
    public ResponseEntity<ApiResponse<List<PopulationChangeResponse>>> listByResident(@PathVariable Integer residentId) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Population changes retrieved successfully", changes.listByResident(residentId)));
    }

    @GetMapping("/household/{householdId}")
    public ResponseEntity<ApiResponse<List<PopulationChangeResponse>>> listByHousehold(@PathVariable Integer householdId) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Population changes retrieved successfully", changes.listByHousehold(householdId)));
    }

    @GetMapping("/pending")
    public ResponseEntity<ApiResponse<List<PopulationChangeResponse>>> listPending() {
        return ResponseEntity.ok(new ApiResponse<>(true, "Pending population changes retrieved successfully", changes.listPending()));
    }

    @PostMapping("/{id}/approve")
    public ResponseEntity<ApiResponse<PopulationChangeResponse>> approve(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Population change approved successfully", changes.approve(id)));
    }

    @PostMapping("/{id}/reject")
    public ResponseEntity<ApiResponse<PopulationChangeResponse>> reject(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Population change rejected successfully", changes.reject(id)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<PopulationChangeResponse>> update(@PathVariable Integer id,
                                                                       @Valid @RequestBody PopulationChangeRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Population change updated successfully", changes.update(id, request)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Integer id) {
        changes.delete(id);
        return ResponseEntity.ok(new ApiResponse<>(true, "Population change deleted successfully", null));
    }
}
