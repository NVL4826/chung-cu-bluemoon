package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.VehicleRequest;
import com.bluemoon.apartment.api.response.VehicleResponse;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class VehicleService {
    private final VehicleRepository vehicles;
    private final HouseholdRepository households;

    public VehicleService(VehicleRepository vehicles, HouseholdRepository households) {
        this.vehicles = vehicles;
        this.households = households;
    }

    public VehicleResponse create(VehicleRequest request) {
        if (vehicles.existsByLicensePlate(request.licensePlate())) {
            throw new InvalidRequestException("License plate already exists");
        }
        Household household = households.findById(request.householdId())
                .orElseThrow(() -> new EntityNotFoundException("Household not found"));

        Vehicle saved = vehicles.save(Vehicle.builder()
                .household(household)
                .licensePlate(request.licensePlate())
                .type(request.type())
                .registeredDate(request.registeredDate())
                .isActive(true)
                .createdBy(CurrentUser.currentUsername())
                .build());
        return ResponseMappers.toVehicleResponse(saved);
    }

    public VehicleResponse update(Integer id, VehicleRequest request) {
        Vehicle vehicle = load(id);

        if (!vehicle.getLicensePlate().equals(request.licensePlate())
                && vehicles.existsByLicensePlate(request.licensePlate())) {
            throw new InvalidRequestException("License plate already exists");
        }
        Household household = households.findById(request.householdId())
                .orElseThrow(() -> new EntityNotFoundException("Household not found"));

        vehicle.setHousehold(household);
        vehicle.setLicensePlate(request.licensePlate());
        vehicle.setType(request.type());
        vehicle.setRegisteredDate(request.registeredDate());
        return ResponseMappers.toVehicleResponse(vehicles.save(vehicle));
    }

    public void delete(Integer id) {
        Vehicle vehicle = load(id);
        vehicles.delete(vehicle);
    }

    @Transactional(readOnly = true)
    public VehicleResponse getById(Integer id) {
        return ResponseMappers.toVehicleResponse(load(id));
    }

    @Transactional(readOnly = true)
    public Page<VehicleResponse> listAll(Pageable pageable) {
        return vehicles.findAll(pageable).map(ResponseMappers::toVehicleResponse);
    }

    @Transactional(readOnly = true)
    public Page<VehicleResponse> listByHousehold(Integer householdId, Pageable pageable) {
        return vehicles.findAllByHouseholdId(householdId, pageable)
                .map(ResponseMappers::toVehicleResponse);
    }

    public VehicleResponse toggleStatus(Integer id) {
        Vehicle vehicle = load(id);
        vehicle.setIsActive(!Boolean.TRUE.equals(vehicle.getIsActive()));
        return ResponseMappers.toVehicleResponse(vehicles.save(vehicle));
    }

    private Vehicle load(Integer id) {
        return vehicles.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Vehicle not found"));
    }
}
