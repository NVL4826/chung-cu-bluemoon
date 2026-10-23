package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.UtilityBill;
import com.bluemoon.apartment.domain.vocabulary.UtilityType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface UtilityBillRepository extends JpaRepository<UtilityBill, Integer> {
    List<UtilityBill> findAllByHouseholdId(Integer householdId);

    List<UtilityBill> findAllByHouseholdIdAndMonthYear(Integer householdId, String monthYear);

    List<UtilityBill> findAllByHouseholdIdAndTypeAndMonthYear(
            Integer householdId, UtilityType type, String monthYear);

    boolean existsByHouseholdIdAndTypeAndMonthYear(Integer householdId, UtilityType type, String monthYear);

    Page<UtilityBill> findAllByHouseholdId(Integer householdId, Pageable pageable);

    Page<UtilityBill> findAllByHouseholdIdAndMonthYear(Integer householdId, String monthYear, Pageable pageable);
}
