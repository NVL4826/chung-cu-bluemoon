package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.FeeType;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FeeTypeRepository extends JpaRepository<FeeType, Integer> {
    Optional<FeeType> findByName(String name);

    List<FeeType> findAllByIsRequired(Boolean isRequired);
}
