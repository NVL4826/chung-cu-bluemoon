package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.Resident;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ResidentRepository extends JpaRepository<Resident, Integer> {
    List<Resident> findAllByHouseholdId(Integer householdId);

    Optional<Resident> findByIdCardNumber(String idCardNumber);
}
