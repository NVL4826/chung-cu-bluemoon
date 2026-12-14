package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.DonationTypeRequest;
import com.bluemoon.apartment.api.response.DonationTypeDetailResponse;
import com.bluemoon.apartment.api.response.DonationTypeResponse;
import com.bluemoon.apartment.common.validation.TextSearch;
import com.bluemoon.apartment.common.error.DuplicateDataException;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.DonationType;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationTypeRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;

/** Danh mục Loại đóng góp (SRS NV03/UC029-031): tìm theo tên/trạng thái, ngừng áp dụng thay vì xoá. */
@Service
@Transactional
public class DonationTypeService {
    private final DonationTypeRepository types;
    private final DonationCampaignRepository campaigns;

    public DonationTypeService(DonationTypeRepository types) {
        this(types, null);
    }

    @Autowired
    public DonationTypeService(DonationTypeRepository types, DonationCampaignRepository campaigns) {
        this.types = types;
        this.campaigns = campaigns;
    }

    public DonationTypeResponse create(DonationTypeRequest request) {
        String name = request.name().trim();
        requireLengths(name, request.description());
        if (types.findByNameIgnoreCase(name).isPresent()) {
            throw new DuplicateDataException("Donation type with this name already exists");
        }
        DonationType saved = types.save(DonationType.builder()
                .name(name).description(request.description()).active(true)
                .createdBy(CurrentUser.currentUsername()).build());
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public DonationTypeResponse getById(Integer id) {
        return toResponse(load(id));
    }

    /**
     * UC029: lọc theo tên chứa chuỗi (trim, không phân biệt hoa/thường, không bỏ dấu) và trạng thái
     * áp dụng; sắp tên tăng dần, còn áp dụng trước, rồi ngày tạo tăng dần.
     */
    @Transactional(readOnly = true)
    public List<DonationTypeResponse> search(String keyword, Boolean active) {
        return types.findAll().stream()
                .filter(t -> active == null || active.equals(t.getActive()))
                .filter(t -> TextSearch.containsIgnoreCase(t.getName(), keyword))
                .sorted(Comparator.comparing(DonationType::getName, String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(t -> !Boolean.TRUE.equals(t.getActive()))
                        .thenComparing(DonationType::getCreatedAt,
                                Comparator.nullsLast(Comparator.naturalOrder())))
                .map(this::toResponse)
                .toList();
    }

    /** UC029 bước 4: chi tiết kèm mọi Đợt đóng góp thuộc loại, sắp ngày bắt đầu giảm dần rồi ngày tạo giảm dần. */
    @Transactional(readOnly = true)
    public DonationTypeDetailResponse getDetail(Integer id) {
        DonationType type = load(id);
        List<DonationTypeDetailResponse.CampaignBrief> briefs = campaigns == null ? List.of()
                : campaigns.findAllByDonationTypeId(id).stream()
                        .sorted(Comparator.comparing(
                                        com.bluemoon.apartment.domain.entity.DonationCampaign::getStartDate,
                                        Comparator.nullsLast(Comparator.reverseOrder()))
                                .thenComparing(com.bluemoon.apartment.domain.entity.DonationCampaign::getCreatedAt,
                                        Comparator.nullsLast(Comparator.reverseOrder())))
                        .map(c -> new DonationTypeDetailResponse.CampaignBrief(c.getId(), c.getName(),
                                c.getStartDate(), c.getEndDate(), c.getStatus()))
                        .toList();
        return new DonationTypeDetailResponse(toResponse(type), briefs);
    }

    public DonationTypeResponse update(Integer id, DonationTypeRequest request) {
        DonationType type = load(id);
        // UC031: loại đã ngừng vẫn sửa được tên/mô tả (chỉ không áp dụng cho đợt mới).
        String name = request.name().trim();
        requireLengths(name, request.description());
        types.findByNameIgnoreCase(name).filter(o -> !o.getId().equals(id))
                .ifPresent(o -> { throw new DuplicateDataException("Donation type with this name already exists"); });
        type.setName(name);
        type.setDescription(request.description());
        return toResponse(types.save(type));
    }

    public DonationTypeResponse stopApplying(Integer id) {
        DonationType type = load(id);
        if (Boolean.FALSE.equals(type.getActive())) {
            throw new InvalidRequestException("Donation type has already been stopped");
        }
        type.setActive(false);
        return toResponse(types.save(type));
    }

    /** UC030: tên ≤100, mô tả ≤500 (kiểm ở service để cả gọi nội bộ cũng đúng SRS). */
    private void requireLengths(String name, String description) {
        if (name.length() > 100) {
            throw new InvalidRequestException("Donation type name must not exceed 100 characters");
        }
        if (description != null && description.length() > 500) {
            throw new InvalidRequestException("Donation type description must not exceed 500 characters");
        }
    }

    private DonationType load(Integer id) {
        return types.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Donation type not found with id: " + id));
    }

    private DonationTypeResponse toResponse(DonationType type) {
        return new DonationTypeResponse(type.getId(), type.getName(), type.getDescription(),
                type.getActive(), type.getCreatedAt(), type.getUpdatedAt());
    }
}
