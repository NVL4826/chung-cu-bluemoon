package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.response.HistoryRecordResponse;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.HistoryRecord;
import com.bluemoon.apartment.domain.repository.HistoryRecordRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@Service
public class HistoryRecordService {
    private final HistoryRecordRepository records;

    public HistoryRecordService(HistoryRecordRepository records) {
        this.records = records;
    }

    /**
     * Ghi vết thao tác trong cùng giao dịch với nghiệp vụ: lỗi ghi vết phải làm hỏng cả thao tác
     * (SRS UC003 bước 7 "cùng thành công hoặc cùng thất bại", UC062 luồng 4c), không được nuốt lỗi.
     */
    @Transactional
    public void recordAction(String entityType, Integer entityId, String actionType) {
        recordAction(entityType, entityId == null ? null : String.valueOf(entityId), actionType, null);
    }

    @Transactional
    public void recordAction(String entityType, String entityId, String actionType) {
        recordAction(entityType, entityId, actionType, null);
    }

    /** Tương thích ngược: entityId số được lưu dạng chuỗi (cùng cột với id dạng chuỗi như AppUser). */
    @Transactional
    public void recordAction(String entityType, Integer entityId, String actionType, String details) {
        recordAction(entityType, entityId == null ? null : String.valueOf(entityId), actionType, details);
    }

    /**
     * Ghi vết trong giao dịch riêng (UC016 đăng nhập thất bại): bản ghi phải trụ được khi giao dịch
     * nghiệp vụ chính huỷ do ném lỗi. Chỉ dùng cho đường thất bại/thao tác đọc-không-ghi.
     */
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
    public void recordActionInNewTransaction(String entityType, String entityId, String actionType, String details) {
        recordAction(entityType, entityId, actionType, details);
    }

    /** Audit-trail write kèm mô tả thay đổi (giá trị cũ → mới) cho các UC yêu cầu ghi vết chi tiết. */
    @Transactional
    public void recordAction(String entityType, String entityId, String actionType, String details) {
        if (entityType == null || entityType.isBlank()) {
            throw new InvalidRequestException("Entity type cannot be empty");
        }
        if (entityId == null || entityId.isBlank()) {
            throw new InvalidRequestException("Entity ID cannot be null");
        }
        if (actionType == null || actionType.isBlank()) {
            throw new InvalidRequestException("Action type cannot be empty");
        }
        HistoryRecord record = HistoryRecord.builder()
                .entityType(entityType)
                .entityId(entityId)
                .actionType(actionType)
                .performedBy(CurrentUser.currentUsername())
                .details(details)
                .timestamp(LocalDateTime.now())
                .build();
        records.save(record);
        log.debug("Recorded action: {} on {}:{}", actionType, entityType, entityId);
    }

    @Transactional(readOnly = true)
    public HistoryRecordResponse getById(Integer id) {
        return records.findById(id)
                .map(ResponseMappers::toHistoryRecordResponse)
                .orElseThrow(() -> new EntityNotFoundException("History record not found with id: " + id));
    }

    @Transactional(readOnly = true)
    public List<HistoryRecordResponse> listByEntityAndId(String entityType, String entityId) {
        return records.findAllByEntityTypeAndEntityIdOrderByTimestampDesc(entityType, entityId).stream()
                .map(ResponseMappers::toHistoryRecordResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public Page<HistoryRecordResponse> listAll(Pageable pageable) {
        return records.findAll(pageable).map(ResponseMappers::toHistoryRecordResponse);
    }

    @Transactional(readOnly = true)
    public List<HistoryRecordResponse> listByEntityType(String entityType) {
        return records.findAllByEntityTypeOrderByTimestampDesc(entityType).stream()
                .map(ResponseMappers::toHistoryRecordResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<HistoryRecordResponse> listByActionType(String actionType) {
        return records.findAllByActionType(actionType).stream()
                .map(ResponseMappers::toHistoryRecordResponse)
                .toList();
    }
}
