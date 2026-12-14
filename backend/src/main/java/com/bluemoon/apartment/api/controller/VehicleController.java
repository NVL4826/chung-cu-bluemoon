package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.VehicleRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.VehicleResponse;
import com.bluemoon.apartment.application.service.VehicleService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/vehicles")
@PreAuthorize("hasRole('ADMIN')")
public class VehicleController {
    private final VehicleService vehicles;

    public VehicleController(VehicleService vehicles) {
        this.vehicles = vehicles;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<VehicleResponse>> create(@Valid @RequestBody VehicleRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(vehicles.create(request)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<VehicleResponse>> update(@PathVariable Integer id,
                                                               @Valid @RequestBody VehicleRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(vehicles.update(id, request)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Integer id) {
        vehicles.delete(id);
        return ResponseEntity.ok(ApiResponse.ok(null));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<VehicleResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(ApiResponse.ok(vehicles.getById(id)));
    }

    @GetMapping("/household/{householdId}")
    public ResponseEntity<ApiResponse<Page<VehicleResponse>>> listByHousehold(
            @PathVariable Integer householdId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {
        return ResponseEntity.ok(ApiResponse.ok(
                vehicles.listByHousehold(householdId, Paged.pageRequest(page, size, sortBy, direction))));
    }

    @PatchMapping("/{id}/toggle-status")
    public ResponseEntity<ApiResponse<VehicleResponse>> toggleStatus(@PathVariable Integer id) {
        return ResponseEntity.ok(ApiResponse.ok(vehicles.toggleStatus(id)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Page<VehicleResponse>>> listAll(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {
        return ResponseEntity.ok(ApiResponse.ok(
                vehicles.listAll(Paged.pageRequest(page, size, sortBy, direction))));
    }
}
