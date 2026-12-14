package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.FeeCollectionRequest;
import com.bluemoon.apartment.api.response.FeeCollectionResponse;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.FeeTypeRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@Transactional
public class FeeCollectionService {
    private final FeeCollectionRepository collections;
    private final HouseholdRepository households;
    private final FeeTypeRepository feeTypes;
    private final HistoryRecordService history;

    public FeeCollectionService(FeeCollectionRepository collections, HouseholdRepository households,
                                FeeTypeRepository feeTypes, HistoryRecordService history) {
        this.collections = collections;
        this.households = households;
        this.feeTypes = feeTypes;
        this.history = history;
    }

    public FeeCollectionResponse create(FeeCollectionRequest request) {
        Household household = households.findById(request.householdId())
                .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + request.householdId()));
        FeeType feeType = feeTypes.findById(request.feeTypeId())
                .orElseThrow(() -> new EntityNotFoundException("Fee type not found with id: " + request.feeTypeId()));

        boolean duplicate = collections.findAllByHouseholdIdAndYearMonth(request.householdId(), request.yearMonth())
                .stream().anyMatch(c -> c.getFeeType().getId().equals(request.feeTypeId()));
        if (duplicate) {
            throw new InvalidRequestException("Fee collection already exists for this household, fee type, and month");
        }

        Double amount = request.amount();
        if (amount == null) {
            amount = Boolean.TRUE.equals(feeType.getIsPerM2())
                    ? household.getAreaM2() * feeType.getPricePerM2()
                    : feeType.getPricePerM2();
        }

        FeeCollection saved = collections.save(FeeCollection.builder()
                .household(household)
                .feeType(feeType)
                .yearMonth(request.yearMonth())
                .amount(amount)
                .isPaid(request.isPaid() != null ? request.isPaid() : false)
                .paidDate(request.paidDate())
                .paidBy(request.paidBy())
                .collectedBy(request.collectedBy())
                .createdBy(CurrentUser.currentUsername())
                .build());
        history.recordAction("FeeCollection", saved.getId(), "CREATE");
        return ResponseMappers.toFeeCollectionResponse(saved);
    }

    @Transactional(readOnly = true)
    public FeeCollectionResponse getById(Integer id) {
        return collections.findById(id)
                .map(ResponseMappers::toFeeCollectionResponse)
                .orElseThrow(() -> new EntityNotFoundException("Fee collection not found with id: " + id));
    }

    @Transactional(readOnly = true)
    public Page<FeeCollectionResponse> listAll(Pageable pageable) {
        return collections.findAll(pageable).map(ResponseMappers::toFeeCollectionResponse);
    }

    @Transactional(readOnly = true)
    public List<FeeCollectionResponse> listByHousehold(Integer householdId) {
        requireHousehold(householdId);
        return collections.findAllByHouseholdId(householdId).stream()
                .map(ResponseMappers::toFeeCollectionResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<FeeCollectionResponse> listUnpaidByHousehold(Integer householdId) {
        requireHousehold(householdId);
        return collections.findAllByHouseholdIdAndIsPaid(householdId, false).stream()
                .map(ResponseMappers::toFeeCollectionResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<FeeCollectionResponse> listByMonth(YearMonth yearMonth) {
        return collections.findAllByYearMonth(yearMonth).stream()
                .map(ResponseMappers::toFeeCollectionResponse).toList();
    }

    @Transactional(readOnly = true)
    public Page<FeeCollectionResponse> listByMonthPaged(YearMonth yearMonth, Pageable pageable) {
        return collections.findAllByYearMonthOrderByHouseholdIdAsc(yearMonth, pageable)
                .map(ResponseMappers::toFeeCollectionResponse);
    }

    @Transactional(readOnly = true)
    public List<FeeCollectionResponse> listUnpaidByMonth(YearMonth yearMonth) {
        return collections.findAllByYearMonthAndIsPaid(yearMonth, false).stream()
                .map(ResponseMappers::toFeeCollectionResponse).toList();
    }

    public FeeCollectionResponse update(Integer id, FeeCollectionRequest request) {
        FeeCollection collection = load(id);
        requireEditable(collection);
        Double oldAmount = collection.getAmount();
        Boolean oldPaid = collection.getIsPaid();

        if (request.amount() != null) {
            collection.setAmount(request.amount());
        }
        if (request.isPaid() != null) {
            boolean wasPaid = Boolean.TRUE.equals(collection.getIsPaid());
            collection.setIsPaid(request.isPaid());
            if (request.isPaid() && !wasPaid) {
                collection.setPaidDate(request.paidDate() != null ? request.paidDate() : LocalDate.now());
                collection.setPaidBy(request.paidBy());
                collection.setCollectedBy(request.collectedBy());
            } else if (!request.isPaid()) {
                collection.setPaidDate(null);
                collection.setPaidBy(null);
                collection.setCollectedBy(null);
            }
        }

        FeeCollection saved = collections.save(collection);
        history.recordAction("FeeCollection", saved.getId(), "UPDATE",
                "amount: " + oldAmount + " -> " + saved.getAmount()
                        + "; isPaid: " + oldPaid + " -> " + saved.getIsPaid());
        return ResponseMappers.toFeeCollectionResponse(saved);
    }

    public FeeCollectionResponse markPaid(Integer id, String collectedBy) {
        FeeCollection collection = load(id);
        if (Boolean.TRUE.equals(collection.getVoided())) {
            throw new InvalidRequestException("Fee collection has been voided and cannot be paid");
        }
        if (Boolean.TRUE.equals(collection.getIsPaid())) {
            throw new InvalidRequestException("Fee collection is already marked as paid");
        }
        collection.setIsPaid(true);
        collection.setPaidDate(LocalDate.now());
        collection.setCollectedBy(collectedBy);
        return ResponseMappers.toFeeCollectionResponse(collections.save(collection));
    }

    public void delete(Integer id) {
        requireEditable(load(id));
        collections.deleteById(id);
        history.recordAction("FeeCollection", id, "DELETE");
    }

    /** Creates one unpaid collection per required fee type for every household that lacks one. */
    public void generateMonthlyCollections(YearMonth yearMonth) {
        List<FeeType> required = feeTypes.findAllByIsRequired(true);
        if (required.isEmpty()) {
            log.warn("No required fee types found for monthly generation");
            return;
        }
        List<Household> allHouseholds = households.findAll();
        if (allHouseholds.isEmpty()) {
            log.warn("No households found for monthly fee generation");
            return;
        }

        int generated = 0;
        for (Household household : allHouseholds) {
            List<FeeCollection> existing = collections.findAllByHouseholdIdAndYearMonth(household.getId(), yearMonth);
            for (FeeType feeType : required) {
                boolean alreadyThere = existing.stream()
                        .anyMatch(c -> c.getFeeType().getId().equals(feeType.getId()));
                if (alreadyThere) {
                    continue;
                }
                Double amount = Boolean.TRUE.equals(feeType.getIsPerM2())
                        ? household.getAreaM2() * feeType.getPricePerM2()
                        : feeType.getPricePerM2();
                collections.save(FeeCollection.builder()
                        .household(household).feeType(feeType).yearMonth(yearMonth)
                        .amount(amount).isPaid(false).createdBy("system").build());
                generated++;
            }
        }
        log.info("Generated {} fee collections for {} households and {} required fee types for {}",
                generated, allHouseholds.size(), required.size(), yearMonth);
    }

    @Transactional(readOnly = true)
    public Double totalCollected(YearMonth yearMonth) {
        Double total = collections.sumCollectedAmountForMonth(yearMonth);
        return total != null ? total : 0.0;
    }

    @Transactional(readOnly = true)
    public Double totalExpected(YearMonth yearMonth) {
        Double total = collections.sumExpectedAmountForMonth(yearMonth);
        return total != null ? total : 0.0;
    }

    @Transactional(readOnly = true)
    public Map<String, Double> statsByMonth(YearMonth yearMonth) {
        double expected = totalExpected(yearMonth);
        double collected = totalCollected(yearMonth);
        Map<String, Double> stats = new LinkedHashMap<>();
        stats.put("expectedAmount", expected);
        stats.put("collectedAmount", collected);
        stats.put("remainingAmount", expected - collected);
        stats.put("collectionRate", expected > 0 ? (collected / expected) * 100 : 0.0);
        return stats;
    }

    /**
     * Khoản thuộc đợt đã phát hành trở đi không sửa/xoá trực tiếp (SRS UC034):
     * sửa sai phải đóng đợt lập đợt thay thế; đợt đã đóng vẫn ghi nhận nộp khoản còn nợ qua markPaid.
     */
    private void requireEditable(FeeCollection collection) {
        if (Boolean.TRUE.equals(collection.getVoided())) {
            throw new InvalidRequestException("Fee collection has been voided");
        }
        if (collection.getFeeBatch() != null
                && collection.getFeeBatch().getStatus() != com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus.DRAFT) {
            throw new InvalidRequestException(
                    "Fee collection belongs to an issued fee batch; replace the batch instead");
        }
    }

    private FeeCollection load(Integer id) {
        return collections.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Fee collection not found with id: " + id));
    }

    private void requireHousehold(Integer householdId) {
        if (!households.existsById(householdId)) {
            throw new EntityNotFoundException("Household not found with id: " + householdId);
        }
    }
}
