package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.FeeTypeRequest;
import com.bluemoon.apartment.api.response.FeeTypeDetailResponse;
import com.bluemoon.apartment.api.response.FeeTypeResponse;
import com.bluemoon.apartment.common.validation.TextSearch;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchTypeRepository;
import com.bluemoon.apartment.domain.repository.FeeTypeRepository;
import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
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
    private final FeeBatchTypeRepository batchTypes;

    public FeeTypeService(FeeTypeRepository feeTypes, FeeCollectionRepository feeCollections,
                          HistoryRecordService history) {
        this(feeTypes, feeCollections, history, null);
    }

    @Autowired
    public FeeTypeService(FeeTypeRepository feeTypes, FeeCollectionRepository feeCollections,
                          HistoryRecordService history, FeeBatchTypeRepository batchTypes) {
        this.feeTypes = feeTypes;
        this.feeCollections = feeCollections;
        this.history = history;
        this.batchTypes = batchTypes;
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
        history.recordAction("FeeType", saved.getId(), "CREATE",
                "name: -> " + saved.getName() + "; calculationType: -> " + saved.getCalculationType());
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

    /**
     * UC026: lọc theo tên chứa chuỗi (trim, không phân biệt hoa/thường, không bỏ dấu),
     * cách tính dự kiến và trạng thái áp dụng; sắp tên tăng dần, còn áp dụng trước,
     * rồi thời điểm tạo tăng dần; phân trang 5/10/20.
     */
    @Transactional(readOnly = true)
    public Page<FeeTypeResponse> search(String name, FeeCalculationType calculationType,
                                        Boolean active, Pageable pageable) {
        requirePageSize(pageable);
        List<FeeTypeResponse> filtered = feeTypes.findAll().stream()
                .filter(t -> TextSearch.containsIgnoreCase(t.getName(), name))
                .filter(t -> calculationType == null || calculationType == t.getCalculationType())
                .filter(t -> active == null || active.equals(t.getActive()))
                .sorted(Comparator.comparing(FeeType::getName, String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(t -> !Boolean.TRUE.equals(t.getActive()))
                        .thenComparing(FeeType::getCreatedAt,
                                Comparator.nullsLast(Comparator.naturalOrder())))
                .map(ResponseMappers::toFeeTypeResponse)
                .toList();
        return paginate(filtered, pageable);
    }

    /** UC026 bước 4: chi tiết kèm mọi Đợt thu đã dùng loại này, sắp kỳ giảm dần rồi thời điểm tạo giảm dần. */
    @Transactional(readOnly = true)
    public FeeTypeDetailResponse getDetail(Integer id) {
        FeeType feeType = feeTypes.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Fee type not found with id: " + id));
        List<FeeTypeDetailResponse.FeeBatchBrief> briefs = batchTypes == null ? List.of()
                : batchTypes.findAllByFeeTypeId(id).stream()
                        .filter(bt -> bt.getFeeBatch() != null)
                        .sorted(Comparator.comparing(
                                        (com.bluemoon.apartment.domain.entity.FeeBatchType bt) ->
                                                bt.getFeeBatch().getPeriod(),
                                        Comparator.nullsLast(Comparator.reverseOrder()))
                                .thenComparing(bt -> bt.getFeeBatch().getCreatedAt(),
                                        Comparator.nullsLast(Comparator.reverseOrder())))
                        .map(bt -> new FeeTypeDetailResponse.FeeBatchBrief(bt.getFeeBatch().getId(),
                                bt.getFeeBatch().getPeriod(), bt.getFeeBatch().getStatus(),
                                bt.getFeeBatch().getDueDate(), bt.getFeeBatch().getCreatedAt()))
                        .toList();
        return new FeeTypeDetailResponse(ResponseMappers.toFeeTypeResponse(feeType), briefs);
    }

    private static void requirePageSize(Pageable pageable) {
        int size = pageable.getPageSize();
        if (size != 5 && size != 10 && size != 20) {
            throw new InvalidRequestException("Page size must be one of 5, 10, 20");
        }
    }

    private static <T> Page<T> paginate(List<T> all, Pageable pageable) {
        int from = Math.min((int) pageable.getOffset(), all.size());
        int to = Math.min(from + pageable.getPageSize(), all.size());
        return new PageImpl<>(all.subList(from, to),
                PageRequest.of(pageable.getPageNumber(), pageable.getPageSize()), all.size());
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
        // C2 (UC028): sửa loại trên phiên bản cũ bị chặn.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(request.version(), feeType.getVersion(), "Fee type");

        String name = normalizeName(request.name());
        String description = normalizeDescription(request.description());
        // UC028 Mục 1.3: chỉ kiểm trùng tên khi tên thực sự thay đổi so với trước khi sửa
        // (loại đã ngừng có thể trùng tên loại đang còn áp dụng được tạo sau đó).
        if (!name.equalsIgnoreCase(feeType.getName() == null ? "" : feeType.getName().trim())) {
            requireNameAvailable(name, id);
        }
        // UC028 bước 4/4b: sửa cách tính dự kiến chỉ khi chưa dùng lập đợt thu nào ngoài
        // các đợt đã huỷ soạn (gồm cả đợt soạn nháp đã cấu hình loại này).
        if (request.calculationType() != feeType.getCalculationType() && isUsedInBatch(id)) {
            throw new InvalidRequestException(
                    "Cannot change calculation type: fee type has already been used to configure a fee batch");
        }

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

    /** UC028: loại đã dùng lập đợt thu nào ngoài các đợt đã huỷ soạn chưa (cho sửa cách tính dự kiến). */
    private boolean isUsedInBatch(Integer feeTypeId) {
        if (batchTypes == null) {
            return false;
        }
        return batchTypes.findAllByFeeTypeId(feeTypeId).stream()
                .anyMatch(bt -> bt.getFeeBatch() == null
                        || bt.getFeeBatch().getStatus() != com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus.DRAFT_CANCELLED);
    }

    /** UC028: ngừng áp dụng loại khoản thu (không xoá cứng); loại đã ngừng không lập được đợt mới. */
    public FeeTypeResponse stopApplying(Integer id) {
        FeeType feeType = feeTypes.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Fee type not found with id: " + id));
        // UC028 luồng 4c: loại đã ngừng không ngừng lại lần hai.
        if (Boolean.FALSE.equals(feeType.getActive())) {
            throw new InvalidRequestException("Fee type has already been stopped");
        }
        feeType.setActive(false);
        FeeType saved = feeTypes.save(feeType);
        history.recordAction("FeeType", saved.getId(), "STOP_APPLYING", "active: true -> false");
        return ResponseMappers.toFeeTypeResponse(saved);
    }

    public void delete(Integer id) {
        FeeType feeType = feeTypes.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Fee type not found with id: " + id));

        if (!feeCollections.findAllByFeeTypeId(id).isEmpty()) {
            throw new InvalidRequestException("Cannot delete fee type as it is used in fee collections");
        }
        feeTypes.deleteById(id);
        history.recordAction("FeeType", id, "DELETE", "name: " + feeType.getName() + " -> (deleted)");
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
