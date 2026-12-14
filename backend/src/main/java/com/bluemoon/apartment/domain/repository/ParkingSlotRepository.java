package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.ParkingSlot;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ParkingSlotRepository extends JpaRepository<ParkingSlot, Integer> {
    Optional<ParkingSlot> findByCodeIgnoreCase(String code);

    boolean existsByCodeIgnoreCase(String code);
}
