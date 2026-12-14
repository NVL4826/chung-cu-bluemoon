package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.FeeType;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FeeTypeRepository extends JpaRepository<FeeType, Integer> {
    /** UC027/BR-NV03-01: chỉ so trùng tên trong các loại đang còn áp dụng. */
    Optional<FeeType> findByNameIgnoreCaseAndActiveTrue(String name);

    List<FeeType> findAllByActiveTrue();
}
