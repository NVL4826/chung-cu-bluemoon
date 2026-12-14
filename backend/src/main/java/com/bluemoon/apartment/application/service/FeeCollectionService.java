package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.FeeCollectionRequest;
import com.bluemoon.apartment.api.response.FeeBatchHouseholdBrief;
import com.bluemoon.apartment.api.response.FeeBatchHouseholdCollectionsView;
import com.bluemoon.apartment.api.response.FeeCollectionResponse;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.repository.FeeBatchRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.FeeTypeRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional
public class FeeCollectionService {
    private final FeeCollectionRepository collections;
    private final HouseholdRepository households;
    private final FeeTypeRepository feeTypes;
    private final HistoryRecordService history;
    private final FeeBatchRepository batches;

    public FeeCollectionService(FeeCollectionRepository collections, HouseholdRepository households,
                                FeeTypeRepository feeTypes, HistoryRecordService history) {
        this(collections, households, feeTypes, history, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public FeeCollectionService(FeeCollectionRepository collections, HouseholdRepository households,
                                FeeTypeRepository feeTypes, HistoryRecordService history,
                                FeeBatchRepository batches) {
        this.collections = collections;
        this.households = households;
        this.feeTypes = feeTypes;
        this.history = history;
        this.batches = batches;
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
            // Danh mục không chứa đơn giá; khoản thu lập theo đợt đã cấu hình số tiền cụ thể (BR-NV03-02).
            throw new InvalidRequestException("Amount is required for a fee collection");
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

    private FeeBatch requireIssuedBatch(Integer feeBatchId) {
        if (batches == null) {
            throw new InvalidRequestException("Fee batch lookup is unavailable");
        }
        FeeBatch batch = batches.findById(feeBatchId)
                .orElseThrow(() -> new EntityNotFoundException(
                        "Fee batch not found with id: " + feeBatchId));
        if (batch.getStatus() == com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus.DRAFT
                || batch.getStatus() == com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus.DRAFT_CANCELLED) {
            throw new InvalidRequestException(
                    "Fee batch has not been issued; it has no fee collections yet");
        }
        return batch;
    }

    /**
     * UC035 bước 2: danh sách hộ có Khoản thu trong đợt đã phát hành (lọc/hiển thị số căn, chủ hộ
     * theo snapshot khi lập, gồm cả hộ đã kết thúc cư trú còn có khoản trong đợt).
     */
    @Transactional(readOnly = true)
    public List<FeeBatchHouseholdBrief> listHouseholdsInBatch(Integer feeBatchId,
                                                              String apartmentNumber, String headName) {
        requireIssuedBatch(feeBatchId);
        Map<Integer, List<FeeCollection>> byHousehold = new LinkedHashMap<>();
        for (FeeCollection c : collections.findAllByFeeBatchId(feeBatchId)) {
            byHousehold.computeIfAbsent(c.getHousehold().getId(), k -> new java.util.ArrayList<>()).add(c);
        }
        return byHousehold.entrySet().stream()
                .map(e -> {
                    FeeCollection first = e.getValue().get(0);
                    long total = e.getValue().stream()
                            .filter(c -> !Boolean.TRUE.equals(c.getVoided()))
                            .mapToLong(c -> Math.round(c.getAmount() == null ? 0 : c.getAmount()))
                            .sum();
                    return new FeeBatchHouseholdBrief(e.getKey(), first.getSnapshotApartmentNumber(),
                            first.getSnapshotHeadName(), e.getValue().size(), total);
                })
                .filter(b -> apartmentNumber == null || apartmentNumber.isBlank()
                        || (b.snapshotApartmentNumber() != null && b.snapshotApartmentNumber()
                                .toLowerCase(java.util.Locale.ROOT)
                                .contains(apartmentNumber.trim().toLowerCase(java.util.Locale.ROOT))))
                .filter(b -> headName == null || headName.isBlank()
                        || com.bluemoon.apartment.common.validation.TextSearch
                                .containsNormalized(b.snapshotHeadName(), headName))
                .sorted(java.util.Comparator.comparing(
                                (FeeBatchHouseholdBrief b) -> b.snapshotApartmentNumber() == null
                                        ? "" : b.snapshotApartmentNumber(), String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(b -> b.snapshotHeadName() == null ? "" : b.snapshotHeadName(),
                                String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    /**
     * UC035 bước 4: Khoản thu của hộ trong đợt, sắp tên Loại khoản thu tăng dần; lọc thêm theo loại
     * khoản thu (tùy chọn, không đổi tổng toàn đợt). Khoản chưa nộp đã vô hiệu do thay thế đợt
     * hiển thị nhãn replaced và bị loại khỏi "Tổng phải nộp trong đợt".
     */
    @Transactional(readOnly = true)
    public FeeBatchHouseholdCollectionsView listByBatchHousehold(Integer feeBatchId, Integer householdId,
                                                                 Integer feeTypeId) {
        FeeBatch batch = requireIssuedBatch(feeBatchId);
        List<FeeCollection> items = collections.findAllByFeeBatchId(feeBatchId).stream()
                .filter(c -> c.getHousehold().getId().equals(householdId))
                .toList();
        long total = items.stream()
                .filter(c -> !Boolean.TRUE.equals(c.getVoided()))
                .mapToLong(c -> Math.round(c.getAmount() == null ? 0 : c.getAmount()))
                .sum();
        List<FeeCollectionResponse> sorted = items.stream()
                .filter(c -> feeTypeId == null || c.getFeeType().getId().equals(feeTypeId))
                .sorted(java.util.Comparator.comparing(
                                (FeeCollection c) -> c.getFeeType() == null ? "" : c.getFeeType().getName(),
                                String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(c -> c.getFeeType().getId()))
                .map(ResponseMappers::toFeeCollectionResponse)
                .toList();
        String snapshotApartment = items.isEmpty() ? null : items.get(0).getSnapshotApartmentNumber();
        String snapshotHead = items.isEmpty() ? null : items.get(0).getSnapshotHeadName();
        return new FeeBatchHouseholdCollectionsView(batch.getId(), batch.getName(), householdId,
                snapshotApartment, snapshotHead, sorted, total);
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
