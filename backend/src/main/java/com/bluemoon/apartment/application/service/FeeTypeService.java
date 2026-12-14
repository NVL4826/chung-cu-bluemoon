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

@Service
@Transactional
public class FeeTypeService {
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
        if (feeTypes.findByName(request.name()).isPresent()) {
            throw new InvalidRequestException("Fee type with name " + request.name() + " already exists");
        }
        FeeType saved = feeTypes.save(FeeType.builder()
                .name(request.name())
                .description(request.description())
                .pricePerM2(request.pricePerM2())
                .isPerM2(request.isPerM2())
                .isRequired(request.isRequired())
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

    @Transactional(readOnly = true)
    public List<FeeTypeResponse> listRequired() {
        return feeTypes.findAllByIsRequired(true).stream()
                .map(ResponseMappers::toFeeTypeResponse)
                .toList();
    }

    public FeeTypeResponse update(Integer id, FeeTypeRequest request) {
        FeeType feeType = feeTypes.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Fee type not found with id: " + id));

        if (!feeType.getName().equals(request.name())
                && feeTypes.findByName(request.name()).isPresent()) {
            throw new InvalidRequestException("Fee type with name " + request.name() + " already exists");
        }

        String oldName = feeType.getName();
        Double oldPrice = feeType.getPricePerM2();
        Boolean oldPerM2 = feeType.getIsPerM2();
        Boolean oldRequired = feeType.getIsRequired();
        feeType.setName(request.name());
        feeType.setDescription(request.description());
        feeType.setPricePerM2(request.pricePerM2());
        feeType.setIsPerM2(request.isPerM2());
        feeType.setIsRequired(request.isRequired());
        FeeType saved = feeTypes.save(feeType);

        history.recordAction("FeeType", saved.getId(), "UPDATE",
                "name: " + oldName + " -> " + saved.getName()
                        + "; pricePerM2: " + oldPrice + " -> " + saved.getPricePerM2()
                        + "; isPerM2: " + oldPerM2 + " -> " + saved.getIsPerM2()
                        + "; isRequired: " + oldRequired + " -> " + saved.getIsRequired());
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
}
