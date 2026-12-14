package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.Apartment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ApartmentRepository extends JpaRepository<Apartment, Integer> {
    Optional<Apartment> findByCode(String code);

    boolean existsByApartmentNumberIgnoreCase(String apartmentNumber);
}
