package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.VehicleFeeConfig;
import com.bluemoon.apartment.domain.vocabulary.TicketType;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface VehicleFeeConfigRepository extends JpaRepository<VehicleFeeConfig, Integer> {
    Optional<VehicleFeeConfig> findByVehicleTypeAndTicketType(VehicleType vehicleType, TicketType ticketType);
}
