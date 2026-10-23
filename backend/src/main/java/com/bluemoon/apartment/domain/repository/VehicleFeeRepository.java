package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.VehicleFee;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface VehicleFeeRepository extends JpaRepository<VehicleFee, Integer> {
    List<VehicleFee> findAllByVehicleId(Integer vehicleId);

    List<VehicleFee> findAllByVehicleIdAndMonthYear(Integer vehicleId, String monthYear);

    boolean existsByVehicleIdAndMonthYear(Integer vehicleId, String monthYear);

    Page<VehicleFee> findAllByVehicleId(Integer vehicleId, Pageable pageable);

    Page<VehicleFee> findAllByVehicleIdAndMonthYear(Integer vehicleId, String monthYear, Pageable pageable);
}
