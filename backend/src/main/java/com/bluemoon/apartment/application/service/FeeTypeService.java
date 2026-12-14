package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.FeeTypeRequest;
import com.bluemoon.apartment.api.response.FeeTypeResponse;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.FeeTypeRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Danh mục Loại khoản thu (UC027/UC028): tên, mô tả tùy chọn và cách tính dự kiến.
 * Không lưu đơn giá ở danh mục (BR-NV03-02).
 */
@Service
@Transactional
public class FeeTypeService {
    static final int MAX_NAME_LENGTH = 100;
    static final int MAX_DESCRIPTION_LENGTH = 500;

    private final FeeTypeRepository feeTypes;
    private final FeeCollectionRepository feeCollections;
    private final HistoryRecordService history;

    public FeeTypeService(FeeTypeRepository feeTypes, FeeCollectionRepository feeCollections,
                          HistoryRecordService history) {
        this.feeTypes = feeTypes;
        this.feeCollections = feeCollections;
        this.history = history;
    }

    public FeeTypeResponse create(FeeTypeRequest request) {
        String name = normalizeName(request.name());
        String description = normalizeDescription(request.description());
        requireNameAvailable(name, null);

        FeeType saved = feeTypes.save(FeeType.builder()
                .name(name)
                .description(description)
                .calculationType(request.calculationType())
                .active(true)
                .createdBy(CurrentUser.currentUsername())
                .build());
        history.recordAction("FeeType", saved.getId(), "CREATE");
        return ResponseMappers.toFeeTypeResponse(saved);
    }

    @Transactional(readOnly = true)
    public FeeTypeResponse getById(Integer id) {
        return feeTypes.findById(id)
                .map(ResponseMappers::toFeeTypeResponse)
                .orElseThrow(() -> new EntityNotFoundException("Fee type not found with id: " + id));
    }

    @Transactional(readOnly = true)
    public Page<FeeTypeResponse> listAll(Pageable pageable) {
        return feeTypes.findAll(pageable).map(ResponseMappers::toFeeTypeResponse);
    }

    /** UC033 bước 2: danh sách loại còn áp dụng để chọn cấu hình cho đợt mới. */
    @Transactional(readOnly = true)
    public List<FeeTypeResponse> listActive() {
        return feeTypes.findAllByActiveTrue().stream()
                .map(ResponseMappers::toFeeTypeResponse)
                .toList();
    }

    public FeeTypeResponse update(Integer id, FeeTypeRequest request) {
        FeeType feeType = feeTypes.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Fee type not found with id: " + id));

        String name = normalizeName(request.name());
        String description = normalizeDescription(request.description());
        requireNameAvailable(name, id);

        String oldName = feeType.getName();
        String oldDescription = feeType.getDescription();
        var oldCalculationType = feeType.getCalculationType();
        feeType.setName(name);
        feeType.setDescription(description);
        feeType.setCalculationType(request.calculationType());
        FeeType saved = feeTypes.save(feeType);

        history.recordAction("FeeType", saved.getId(), "UPDATE",
                "name: " + oldName + " -> " + saved.getName()
                        + "; description: " + oldDescription + " -> " + saved.getDescription()
                        + "; calculationType: " + oldCalculationType + " -> " + saved.getCalculationType());
        return ResponseMappers.toFeeTypeResponse(saved);
    }

    /** UC028: ngừng áp dụng loại khoản thu (không xoá cứng); loại đã ngừng không lập được đợt mới. */
    public FeeTypeResponse stopApplying(Integer id) {
        FeeType feeType = feeTypes.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Fee type not found with id: " + id));
        feeType.setActive(false);
        FeeType saved = feeTypes.save(feeType);
        history.recordAction("FeeType", saved.getId(), "STOP_APPLYING");
        return ResponseMappers.toFeeTypeResponse(saved);
    }

    public void delete(Integer id) {
        feeTypes.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Fee type not found with id: " + id));

        if (!feeCollections.findAllByFeeTypeId(id).isEmpty()) {
            throw new InvalidRequestException("Cannot delete fee type as it is used in fee collections");
        }
        feeTypes.deleteById(id);
        history.recordAction("FeeType", id, "DELETE");
    }

    /** Kiểm tra trùng tên trong các loại đang còn áp dụng, không phân biệt hoa/thường (BR-NV03-01). */
    private void requireNameAvailable(String name, Integer updatingId) {
        feeTypes.findByNameIgnoreCaseAndActiveTrue(name)
                .filter(existing -> updatingId == null || !existing.getId().equals(updatingId))
                .ifPresent(existing -> {
                    throw new InvalidRequestException("Fee type with name " + name + " already exists");
                });
    }

    private String normalizeName(String name) {
        String trimmed = name == null ? null : name.trim();
        if (trimmed == null || trimmed.isEmpty()) {
            throw new InvalidRequestException("Fee type name is required");
        }
        if (trimmed.length() > MAX_NAME_LENGTH) {
            throw new InvalidRequestException("Fee type name must not exceed 100 characters");
        }
        return trimmed;
    }

    private String normalizeDescription(String description) {
        if (description == null) {
            return null;
        }
        String trimmed = description.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > MAX_DESCRIPTION_LENGTH) {
            throw new InvalidRequestException("Description must not exceed 500 characters");
        }
        return trimmed;
    }
}
