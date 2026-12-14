package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.PopulationChange;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PopulationChangeRepository extends JpaRepository<PopulationChange, Integer> {
    List<PopulationChange> findAllByHouseholdId(Integer householdId);

    List<PopulationChange> findAllByResidentId(Integer residentId);

    List<PopulationChange> findAllByResidentIdOrderByStartDateAscCreatedAtAsc(Integer residentId);

    List<PopulationChange> findAllByIsApproved(Boolean isApproved);

    Page<PopulationChange> findAllByIsApproved(Boolean isApproved, Pageable pageable);
}
