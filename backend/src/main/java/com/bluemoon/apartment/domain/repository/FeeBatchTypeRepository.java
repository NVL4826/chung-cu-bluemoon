package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.FeeBatchType;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FeeBatchTypeRepository extends JpaRepository<FeeBatchType, Integer> {
    List<FeeBatchType> findAllByFeeBatchId(Integer feeBatchId);

    /** UC026: các đợt thu đã cấu hình dùng loại khoản thu này. */
    List<FeeBatchType> findAllByFeeTypeId(Integer feeTypeId);

    void deleteAllByFeeBatchId(Integer feeBatchId);
}
