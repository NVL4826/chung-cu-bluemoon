package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.Complaint;
import com.bluemoon.apartment.domain.vocabulary.ComplaintStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ComplaintRepository extends JpaRepository<Complaint, Integer> {
    List<Complaint> findAllByOrderBySubmittedAtDesc();

    List<Complaint> findAllByHouseholdIdOrderBySubmittedAtDesc(Integer householdId);

    List<Complaint> findAllByStatusOrderBySubmittedAtDesc(ComplaintStatus status);
}
