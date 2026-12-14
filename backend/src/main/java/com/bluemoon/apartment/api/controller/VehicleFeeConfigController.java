package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.VehicleFeeConfigRequest;
import com.bluemoon.apartment.api.response.VehicleFeeConfigResponse;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.domain.entity.VehicleFeeConfig;
import com.bluemoon.apartment.domain.repository.VehicleFeeConfigRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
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

/** Straight-through config CRUD on the repository (no service layer, as in the reference). */
@RestController
@RequestMapping("/api/v1/vehicle-fee-configs")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class VehicleFeeConfigController {
    private final VehicleFeeConfigRepository configs;

    public VehicleFeeConfigController(VehicleFeeConfigRepository configs) {
        this.configs = configs;
    }

    @GetMapping
    public List<VehicleFeeConfigResponse> listAll() {
        return configs.findAll().stream().map(this::toResponse).toList();
    }

    @PostMapping
    public ResponseEntity<VehicleFeeConfigResponse> create(@Validated @RequestBody VehicleFeeConfigRequest request) {
        requireValidPrice(request);
        requirePairAvailable(request, null);
        VehicleFeeConfig saved = configs.save(VehicleFeeConfig.builder()
                .vehicleType(request.vehicleType())
                .ticketType(request.ticketType())
                .price(request.price())
                .build());
        return ResponseEntity.ok(toResponse(saved));
    }

    @PutMapping("/{id}")
    public ResponseEntity<VehicleFeeConfigResponse> update(@PathVariable Integer id,
                                                           @Validated @RequestBody VehicleFeeConfigRequest request) {
        VehicleFeeConfig config = configs.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Vehicle fee config not found with id: " + id));
        requireValidPrice(request);
        requirePairAvailable(request, id);
        config.setVehicleType(request.vehicleType());
        config.setTicketType(request.ticketType());
        config.setPrice(request.price());
        return ResponseEntity.ok(toResponse(configs.save(config)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Integer id) {
        configs.deleteById(id);
        return ResponseEntity.noContent().build();
    }


    private void requireValidPrice(VehicleFeeConfigRequest request) {
        if (request.price() == null || request.price() <= 0 || request.price() != Math.rint(request.price())) {
            throw new com.bluemoon.apartment.common.error.InvalidRequestException(
                    "Price must be a positive whole number");
        }
    }

    private void requirePairAvailable(VehicleFeeConfigRequest request, Integer excludeId) {
        configs.findByVehicleTypeAndTicketType(request.vehicleType(), request.ticketType())
                .filter(existing -> excludeId == null || !existing.getId().equals(excludeId))
                .ifPresent(existing -> {
                    throw new com.bluemoon.apartment.common.error.DuplicateDataException(
                            "Fee config already exists for this vehicle type and ticket type");
                });
    }

    private VehicleFeeConfigResponse toResponse(VehicleFeeConfig config) {
        return new VehicleFeeConfigResponse(
                config.getId(), config.getVehicleType(), config.getTicketType(), config.getPrice());
    }
}
