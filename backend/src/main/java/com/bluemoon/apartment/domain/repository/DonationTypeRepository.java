package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.DonationType;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DonationTypeRepository extends JpaRepository<DonationType, Integer> {
    Optional<DonationType> findByNameIgnoreCase(String name);

    List<DonationType> findAllByActive(Boolean active);
}
