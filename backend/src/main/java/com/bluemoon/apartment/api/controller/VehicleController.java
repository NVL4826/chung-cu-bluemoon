package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.AssignParkingSlotRequest;
import com.bluemoon.apartment.api.request.ResidentVehicleRegisterRequest;
import com.bluemoon.apartment.api.request.VehicleReasonRequest;
import com.bluemoon.apartment.api.request.VehicleRequest;
import com.bluemoon.apartment.api.request.VehicleVerifyRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.VehicleResponse;
import com.bluemoon.apartment.application.service.VehicleService;
import com.bluemoon.apartment.domain.vocabulary.VehicleStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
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

    @PostMapping("/resident-register")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<VehicleResponse>> registerByResident(
            @Valid @RequestBody ResidentVehicleRegisterRequest request) {
        return ResponseEntity.status(org.springframework.http.HttpStatus.CREATED)
                .body(ApiResponse.ok(vehicles.registerByResident(request)));
    }

    @PutMapping("/{id}/resident")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<VehicleResponse>> residentUpdate(@PathVariable Integer id,
                                                                       @Valid @RequestBody VehicleRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(vehicles.residentUpdate(id, request)));
    }

    @PostMapping("/{id}/resident-cancel")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<VehicleResponse>> residentCancel(@PathVariable Integer id,
                                                                       @RequestBody(required = false) VehicleReasonRequest request) {
        String reason = request == null ? null : request.reason();
        return ResponseEntity.ok(ApiResponse.ok(vehicles.residentCancel(id, reason)));
    }

    @PostMapping("/{id}/resident-stop-sending")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<VehicleResponse>> residentStopSending(@PathVariable Integer id,
                                                                            @RequestBody(required = false) VehicleReasonRequest request) {
        String reason = request == null ? null : request.reason();
        return ResponseEntity.ok(ApiResponse.ok(vehicles.residentStopSending(id, reason)));
    }

    @PostMapping("/{id}/resident-parking-slot")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<VehicleResponse>> residentAssignSlot(
            @PathVariable Integer id, @Valid @RequestBody AssignParkingSlotRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(vehicles.residentAssignParkingSlot(id, request.slotId())));
    }

    @DeleteMapping("/{id}/resident-parking-slot")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<VehicleResponse>> residentUnassignSlot(@PathVariable Integer id) {
        return ResponseEntity.ok(ApiResponse.ok(vehicles.residentUnassignParkingSlot(id)));
    }

    @PostMapping("/{id}/verify")
    public ResponseEntity<ApiResponse<VehicleResponse>> verify(@PathVariable Integer id,
                                                               @Valid @RequestBody VehicleVerifyRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(vehicles.verify(id, request.approved(), request.reason())));
    }

    @PostMapping("/{id}/cancel-registration")
    public ResponseEntity<ApiResponse<VehicleResponse>> cancelRegistration(@PathVariable Integer id,
                                                                           @RequestBody(required = false) VehicleReasonRequest request) {
        String reason = request == null ? null : request.reason();
        return ResponseEntity.ok(ApiResponse.ok(vehicles.cancelRegistration(id, reason, true)));
    }

    @PostMapping("/{id}/stop-sending")
    public ResponseEntity<ApiResponse<VehicleResponse>> stopSending(@PathVariable Integer id,
                                                                    @RequestBody(required = false) VehicleReasonRequest request) {
        String reason = request == null ? null : request.reason();
        return ResponseEntity.ok(ApiResponse.ok(vehicles.stopSending(id, reason)));
    }

    @PostMapping("/{id}/parking-slot")
    public ResponseEntity<ApiResponse<VehicleResponse>> assignSlot(@PathVariable Integer id,
                                                                   @Valid @RequestBody AssignParkingSlotRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(vehicles.assignParkingSlot(id, request.slotId())));
    }

    @DeleteMapping("/{id}/parking-slot")
    public ResponseEntity<ApiResponse<VehicleResponse>> unassignSlot(@PathVariable Integer id) {
        return ResponseEntity.ok(ApiResponse.ok(vehicles.unassignParkingSlot(id)));
    }

    @GetMapping("/search")
    public ResponseEntity<ApiResponse<java.util.List<VehicleResponse>>> search(
            @RequestParam(required = false) VehicleStatus status,
            @RequestParam(required = false) VehicleType type,
            @RequestParam(required = false) String plate) {
        return ResponseEntity.ok(ApiResponse.ok(vehicles.search(status, type, plate)));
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
