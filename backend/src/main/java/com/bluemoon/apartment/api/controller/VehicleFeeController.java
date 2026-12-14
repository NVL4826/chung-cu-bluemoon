package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.VehicleFeeRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.VehicleFeeResponse;
import com.bluemoon.apartment.application.service.VehicleFeeService;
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
@RequestMapping("/api/v1/vehicle-fees")
public class VehicleFeeController {
    private final VehicleFeeService fees;

    public VehicleFeeController(VehicleFeeService fees) {
        this.fees = fees;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<VehicleFeeResponse>> create(@Valid @RequestBody VehicleFeeRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(fees.create(request)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<VehicleFeeResponse>> update(@PathVariable Integer id,
                                                                  @Valid @RequestBody VehicleFeeRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(fees.update(id, request)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Integer id) {
        fees.delete(id);
        return ResponseEntity.ok(ApiResponse.ok(null));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<VehicleFeeResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(ApiResponse.ok(fees.getById(id)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Page<VehicleFeeResponse>>> listAll(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {
        return ResponseEntity.ok(ApiResponse.ok(fees.listAll(Paged.pageRequest(page, size, sortBy, direction))));
    }

    @GetMapping("/vehicle/{vehicleId}")
    public ResponseEntity<ApiResponse<Page<VehicleFeeResponse>>> listByVehicle(
            @PathVariable Integer vehicleId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {
        return ResponseEntity.ok(ApiResponse.ok(
                fees.listByVehicle(vehicleId, Paged.pageRequest(page, size, sortBy, direction))));
    }

    @GetMapping("/vehicle/{vehicleId}/month/{monthYear}")
    public ResponseEntity<ApiResponse<Page<VehicleFeeResponse>>> listByVehicleAndMonth(
            @PathVariable Integer vehicleId,
            @PathVariable String monthYear,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {
        return ResponseEntity.ok(ApiResponse.ok(
                fees.listByVehicleAndMonth(vehicleId, monthYear, Paged.pageRequest(page, size, sortBy, direction))));
    }

    @PatchMapping("/{id}/unmark-as-paid")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<com.bluemoon.apartment.api.response.VehicleFeeResponse>> unmarkPaid(
            @PathVariable Integer id,
            @RequestBody(required = false) java.util.Map<String, String> body) {
        String reason = body == null ? null : body.get("reason");
        return ResponseEntity.ok(ApiResponse.ok(fees.unmarkPaid(id, reason)));
    }

    @PatchMapping("/{id}/mark-as-paid")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<VehicleFeeResponse>> markPaid(@PathVariable Integer id) {
        return ResponseEntity.ok(ApiResponse.ok(fees.markPaid(id)));
    }

    @PostMapping("/day-ticket")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<VehicleFeeResponse>> createDayTicket(@Valid @RequestBody VehicleFeeRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(fees.createDayTicket(request)));
    }

    @PostMapping("/{id}/renew")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<VehicleFeeResponse>> renewMonthly(@PathVariable Integer id) {
        return ResponseEntity.ok(ApiResponse.ok(fees.renewMonthly(id)));
    }
}
