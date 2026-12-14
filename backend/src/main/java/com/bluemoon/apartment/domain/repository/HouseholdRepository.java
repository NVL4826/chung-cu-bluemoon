package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface HouseholdRepository extends JpaRepository<Household, Integer> {

    Optional<Household> findByHouseholdCode(String householdCode);

    boolean existsByApartmentIdAndStatus(Integer apartmentId, HouseholdStatus status);

    List<Household> findAllByApartmentId(Integer apartmentId);

    /** Case-insensitive substring match across code, apartment number, owner and address. */
    @Query("""
            SELECT h FROM Household h
            WHERE LOWER(h.householdCode) LIKE LOWER(CONCAT('%', :keyword, '%'))
               OR LOWER(h.apartmentNumber) LIKE LOWER(CONCAT('%', :keyword, '%'))
               OR LOWER(h.ownerName) LIKE LOWER(CONCAT('%', :keyword, '%'))
               OR LOWER(h.address) LIKE LOWER(CONCAT('%', :keyword, '%'))
            """)
    List<Household> searchByKeyword(@Param("keyword") String keyword);
}
