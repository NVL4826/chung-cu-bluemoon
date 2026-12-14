package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.Vehicle;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface VehicleRepository extends JpaRepository<Vehicle, Integer> {
    List<Vehicle> findAllByHouseholdId(Integer householdId);

    boolean existsByLicensePlate(String licensePlate);

    boolean existsByLicensePlateAndStatusIn(String licensePlate,
                                            java.util.Collection<com.bluemoon.apartment.domain.vocabulary.VehicleStatus> statuses);

    java.util.List<Vehicle> findAllByStatus(com.bluemoon.apartment.domain.vocabulary.VehicleStatus status);

    java.util.List<Vehicle> findAllByParkingSlotId(Integer parkingSlotId);

    Page<Vehicle> findAllByHouseholdId(Integer householdId, Pageable pageable);
}
