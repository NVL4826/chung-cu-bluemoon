package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.ParkingSlotRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.ParkingSlotResponse;
import com.bluemoon.apartment.api.response.VehicleBySlotView;
import com.bluemoon.apartment.api.response.VehicleResponse;
import com.bluemoon.apartment.application.service.ParkingSlotService;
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
@RequestMapping("/api/v1/parking-slots")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class ParkingSlotController {
    private final ParkingSlotService slots;

    public ParkingSlotController(ParkingSlotService slots) {
        this.slots = slots;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<ParkingSlotResponse>> create(@Valid @RequestBody ParkingSlotRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Parking slot created successfully", slots.create(request)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<ParkingSlotResponse>> update(@PathVariable Integer id,
                                                                   @Valid @RequestBody ParkingSlotRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Parking slot updated successfully", slots.update(id, request)));
    }

    @PostMapping("/{id}/stop-using")
    public ResponseEntity<ApiResponse<ParkingSlotResponse>> stopUsing(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Parking slot stopped successfully", slots.stopUsing(id)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<ParkingSlotResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Parking slot retrieved successfully", slots.getById(id)));
    }

    /** UC050: lọc mã vị trí chứa chuỗi, chỉ vị trí trống khi free=true. */
    @GetMapping
    public ResponseEntity<ApiResponse<List<ParkingSlotResponse>>> list(
            @RequestParam(required = false) String code,
            @RequestParam(required = false) Boolean free) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Parking slots retrieved successfully", slots.list(code, free)));
    }

    /** UC050 bước 4: vị trí kèm phương tiện đang gửi tại thời điểm xem. */
    @GetMapping("/{id}/vehicle")
    public ResponseEntity<ApiResponse<VehicleBySlotView>> vehicleBySlot(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Vehicle retrieved successfully", slots.vehicleBySlotView(id)));
    }
}
