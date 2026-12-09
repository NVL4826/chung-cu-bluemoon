package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.Vehicle;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface VehicleRepository extends JpaRepository<Vehicle, Integer> {
    List<Vehicle> findAllByHouseholdId(Integer householdId);

    boolean existsByLicensePlate(String licensePlate);

    Page<Vehicle> findAllByHouseholdId(Integer householdId, Pageable pageable);
}
