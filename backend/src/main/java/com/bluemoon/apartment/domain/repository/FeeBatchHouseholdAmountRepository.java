package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.FeeBatchHouseholdAmount;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FeeBatchHouseholdAmountRepository extends JpaRepository<FeeBatchHouseholdAmount, Integer> {
    List<FeeBatchHouseholdAmount> findAllByFeeBatchTypeId(Integer feeBatchTypeId);

    void deleteAllByFeeBatchTypeId(Integer feeBatchTypeId);
}
