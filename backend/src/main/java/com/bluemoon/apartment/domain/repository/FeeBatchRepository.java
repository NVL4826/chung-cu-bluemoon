package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.FeeBatch;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FeeBatchRepository extends JpaRepository<FeeBatch, Integer> {
    List<FeeBatch> findAllByOrderByCreatedAtDesc();
}
