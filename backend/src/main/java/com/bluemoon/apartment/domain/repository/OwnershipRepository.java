package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.Ownership;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface OwnershipRepository extends JpaRepository<Ownership, Integer> {
    List<Ownership> findAllByApartmentIdOrderByStartDateDesc(Integer apartmentId);

    List<Ownership> findAllByApartmentIdAndEndDateIsNull(Integer apartmentId);

    long countByApartmentIdAndEndDateIsNull(Integer apartmentId);
}
