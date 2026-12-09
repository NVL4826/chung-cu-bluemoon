package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.HistoryRecord;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface HistoryRecordRepository extends JpaRepository<HistoryRecord, Integer> {
    List<HistoryRecord> findAllByEntityTypeAndEntityIdOrderByTimestampDesc(String entityType, Integer entityId);

    List<HistoryRecord> findAllByEntityTypeOrderByTimestampDesc(String entityType);

    List<HistoryRecord> findAllByActionType(String actionType);
}
