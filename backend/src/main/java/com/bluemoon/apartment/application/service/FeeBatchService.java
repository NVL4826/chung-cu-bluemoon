package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.CreateFeeBatchRequest;
import com.bluemoon.apartment.api.request.FeeBatchTypeRequest;
import com.bluemoon.apartment.api.response.FeeBatchPreviewResponse;
import com.bluemoon.apartment.api.response.FeeBatchResponse;
import com.bluemoon.apartment.api.response.FeeBatchTypeResponse;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeBatchType;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.FeeBatchRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchTypeRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.FeeTypeRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/**
 * Đợt thu theo SRS NV03 (UC032-035): soạn nháp với cấu hình đơn giá theo đợt, xem trước căn cứ
 * và kiểm tra trùng hộ x loại x kỳ trước phát hành, phát hành chốt snapshot hộ, đóng đợt,
 * hủy soạn, và thay thế đợt đã phát hành (khoản chưa nộp bị vô hiệu, đã nộp giữ nguyên).
 * Tiền làm tròn đến đồng từng khoản; trần đơn giá diện tích 10tr/m2/kỳ, trần 100tr cho khoản
 * theo hộ/phương tiện/thu hộ; khoản làm tròn về 0₫ không sinh.
 */
@Service
@Transactional
public class FeeBatchService {
    static final long MAX_AREA_UNIT_PRICE_VND = 10_000_000L;
    static final long MAX_ITEM_AMOUNT_VND = 100_000_000L;

    private final FeeBatchRepository batches;
    private final FeeBatchTypeRepository batchTypes;
    private final FeeTypeRepository feeTypes;
    private final FeeCollectionRepository collections;
    private final HouseholdRepository households;
    private final ResidentRepository residents;
    private final VehicleRepository vehicles;

    public FeeBatchService(FeeBatchRepository batches, FeeBatchTypeRepository batchTypes,
                           FeeTypeRepository feeTypes, FeeCollectionRepository collections,
                           HouseholdRepository households, ResidentRepository residents,
                           VehicleRepository vehicles) {
        this.batches = batches;
        this.batchTypes = batchTypes;
        this.feeTypes = feeTypes;
        this.collections = collections;
        this.households = households;
        this.residents = residents;
        this.vehicles = vehicles;
    }

    public FeeBatchResponse createDraft(CreateFeeBatchRequest request) {
        FeeBatch batch = FeeBatch.builder()
                .name(request.name())
                .period(request.period())
                .dueDate(request.dueDate())
                .status(FeeBatchStatus.DRAFT)
                .createdBy(CurrentUser.currentUsername())
                .build();
        FeeBatch saved = batches.save(batch);
        for (FeeBatchTypeRequest typeRequest : request.types()) {
            batchTypes.save(toEntity(saved, typeRequest));
        }
        return toResponse(saved);
    }

    public FeeBatchResponse updateDraft(Integer id, CreateFeeBatchRequest request) {
        FeeBatch batch = load(id);
        requireStatus(batch, FeeBatchStatus.DRAFT, "Only a draft fee batch can be updated");
        batch.setName(request.name());
        batch.setPeriod(request.period());
        batch.setDueDate(request.dueDate());
        batches.save(batch);
        batchTypes.deleteAllByFeeBatchId(id);
        for (FeeBatchTypeRequest typeRequest : request.types()) {
            batchTypes.save(toEntity(batch, typeRequest));
        }
        return toResponse(batch);
    }

    @Transactional(readOnly = true)
    public FeeBatchResponse getById(Integer id) {
        return toResponse(load(id));
    }

    @Transactional(readOnly = true)
    public List<FeeBatchResponse> list() {
        return batches.findAllByOrderByCreatedAtDesc().stream().map(this::toResponse).toList();
    }

    /** UC033: xem trước căn cứ tính từng khoản sẽ sinh và các xung đột trùng lặp, chưa lưu khoản thu nào. */
    @Transactional(readOnly = true)
    public FeeBatchPreviewResponse preview(Integer id) {
        FeeBatch batch = load(id);
        return computePreview(batch);
    }

    public FeeBatchResponse issue(Integer id) {
        FeeBatch batch = load(id);
        requireStatus(batch, FeeBatchStatus.DRAFT, "Only a draft fee batch can be issued");
        FeeBatchPreviewResponse preview = computePreview(batch);
        if (!preview.conflicts().isEmpty()) {
            throw new InvalidRequestException("Cannot issue fee batch with duplicates: "
                    + String.join("; ", preview.conflicts()));
        }
        for (FeeBatchPreviewResponse.Row row : preview.rows()) {
            Household household = households.findById(row.householdId()).orElseThrow();
            FeeType feeType = feeTypes.findById(row.feeTypeId()).orElseThrow();
            collections.save(FeeCollection.builder()
                    .household(household)
                    .feeType(feeType)
                    .feeBatch(batch)
                    .yearMonth(batch.getPeriod())
                    .dueDate(batch.getDueDate())
                    .amount((double) row.amountVnd())
                    .isPaid(false)
                    .voided(false)
                    .snapshotApartmentNumber(household.getApartmentNumber())
                    .snapshotHeadName(headNameOf(household))
                    .snapshotAreaM2(household.getAreaM2())
                    .basisDescription(row.basis())
                    .createdBy(CurrentUser.currentUsername())
                    .build());
        }
        batch.setStatus(FeeBatchStatus.ISSUED);
        batch.setIssuedAt(LocalDateTime.now());
        batches.save(batch);
        return toResponse(batch);
    }

    public FeeBatchResponse close(Integer id) {
        FeeBatch batch = load(id);
        requireStatus(batch, FeeBatchStatus.ISSUED, "Only an issued fee batch can be closed");
        batch.setStatus(FeeBatchStatus.CLOSED);
        batch.setClosedAt(LocalDateTime.now());
        batches.save(batch);
        return toResponse(batch);
    }

    /** UC034: hủy đợt đang soạn (tách bạch với đã đóng). */
    public FeeBatchResponse cancelDraft(Integer id) {
        FeeBatch batch = load(id);
        requireStatus(batch, FeeBatchStatus.DRAFT, "Only a draft fee batch can be cancelled");
        batch.setStatus(FeeBatchStatus.DRAFT_CANCELLED);
        batches.save(batch);
        return toResponse(batch);
    }

    /**
     * UC034: sửa sai sau phát hành — đóng đợt cũ, lập đợt thay thế ở trạng thái soạn,
     * vô hiệu các khoản chưa nộp của đợt cũ (khoản đã nộp giữ nguyên toàn bộ).
     */
    public FeeBatchResponse replace(Integer id) {
        FeeBatch old = load(id);
        if (old.getStatus() != FeeBatchStatus.ISSUED && old.getStatus() != FeeBatchStatus.CLOSED) {
            throw new InvalidRequestException("Only an issued or closed fee batch can be replaced");
        }
        FeeBatch replacement = FeeBatch.builder()
                .name(old.getName())
                .period(old.getPeriod())
                .dueDate(old.getDueDate())
                .status(FeeBatchStatus.DRAFT)
                .replacesBatchId(old.getId())
                .createdBy(CurrentUser.currentUsername())
                .build();
        FeeBatch savedReplacement = batches.save(replacement);
        for (FeeBatchType oldType : batchTypes.findAllByFeeBatchId(old.getId())) {
            batchTypes.save(FeeBatchType.builder()
                    .feeBatch(savedReplacement)
                    .feeType(oldType.getFeeType())
                    .calculationType(oldType.getCalculationType())
                    .unitPriceVnd(oldType.getUnitPriceVnd())
                    .onBehalfAmountVnd(oldType.getOnBehalfAmountVnd())
                    .build());
        }
        for (FeeCollection collection : collections.findAllByFeeBatchId(old.getId())) {
            if (!Boolean.TRUE.equals(collection.getIsPaid()) && !Boolean.TRUE.equals(collection.getVoided())) {
                collection.setVoided(true);
                collection.setVoidReason("Replaced by fee batch " + savedReplacement.getId());
                collections.save(collection);
            }
        }
        old.setStatus(FeeBatchStatus.CLOSED);
        old.setClosedAt(LocalDateTime.now());
        old.setReplacedByBatchId(savedReplacement.getId());
        batches.save(old);
        return toResponse(savedReplacement);
    }

    private FeeBatchPreviewResponse computePreview(FeeBatch batch) {
        List<FeeBatchType> types = batchTypes.findAllByFeeBatchId(batch.getId());
        if (types.isEmpty()) {
            throw new InvalidRequestException("Fee batch has no fee types configured");
        }
        List<Household> activeHouseholds = households.findAll().stream()
                .filter(h -> h.getStatus() == null || h.getStatus() == HouseholdStatus.ACTIVE)
                .toList();
        Set<Integer> householdsInBatch = new java.util.HashSet<>();
        List<FeeBatchPreviewResponse.Row> rows = new ArrayList<>();
        List<String> conflicts = new ArrayList<>();

        for (Household household : activeHouseholds) {
            for (FeeBatchType type : types) {
                long amount = amountFor(household, type);
                if (amount == 0) {
                    continue; // làm tròn về 0₫: không sinh Khoản thu
                }
                if (type.getCalculationType() != FeeCalculationType.PER_AREA && amount > MAX_ITEM_AMOUNT_VND) {
                    throw new InvalidRequestException(
                            "Fee item exceeds the 100,000,000 VND cap for household "
                                    + household.getHouseholdCode() + " / " + type.getFeeType().getName());
                }
                var existing = collections.findAllByHouseholdIdAndFeeTypeIdAndYearMonthAndVoidedIsFalse(
                        household.getId(), type.getFeeType().getId(), batch.getPeriod());
                // Khoản đã nộp ở đợt gốc được thay thế giữ nguyên ở đợt cũ; đợt mới không sinh lại khoản đó.
                boolean settledInReplacedBatch = batch.getReplacesBatchId() != null && existing.stream()
                        .anyMatch(c -> Boolean.TRUE.equals(c.getIsPaid())
                                && c.getFeeBatch() != null
                                && batch.getReplacesBatchId().equals(c.getFeeBatch().getId()));
                if (settledInReplacedBatch) {
                    continue;
                }
                boolean duplicate = !existing.isEmpty();
                if (duplicate) {
                    conflicts.add("Household " + household.getHouseholdCode() + " already has fee type "
                            + type.getFeeType().getName() + " in period " + batch.getPeriod());
                    continue;
                }
                rows.add(new FeeBatchPreviewResponse.Row(household.getId(), household.getHouseholdCode(),
                        household.getApartmentNumber(), type.getFeeType().getId(), type.getFeeType().getName(),
                        amount, basisOf(household, type, amount)));
                householdsInBatch.add(household.getId());
            }
        }
        long total = rows.stream().mapToLong(FeeBatchPreviewResponse.Row::amountVnd).sum();
        return new FeeBatchPreviewResponse(batch.getId(), rows, conflicts, total, householdsInBatch.size());
    }

    /** Xe đang gửi của hộ (SRS NV05: chỉ xe đang gửi mới tính phí; bản ghi cũ không trạng thái dựa isActive). */
    private java.util.List<com.bluemoon.apartment.domain.entity.Vehicle> sendingVehicles(Household household) {
        return vehicles.findAllByHouseholdId(household.getId()).stream()
                .filter(v -> v.getStatus() == com.bluemoon.apartment.domain.vocabulary.VehicleStatus.SENDING
                        || (v.getStatus() == null && Boolean.TRUE.equals(v.getIsActive())))
                .toList();
    }

    private long amountFor(Household household, FeeBatchType type) {
        return switch (type.getCalculationType()) {
            case PER_AREA -> Math.round((household.getAreaM2() == null ? 0 : household.getAreaM2())
                    * (type.getUnitPriceVnd() == null ? 0L : type.getUnitPriceVnd()));
            case PER_HOUSEHOLD -> type.getUnitPriceVnd() == null ? 0L : type.getUnitPriceVnd();
            case PER_VEHICLE -> (long) sendingVehicles(household).size()
                    * (type.getUnitPriceVnd() == null ? 0L : type.getUnitPriceVnd());
            case COLLECTION_ON_BEHALF -> {
                if (type.getOnBehalfAmountVnd() == null) {
                    throw new InvalidRequestException("On-behalf amount is required for fee type "
                            + type.getFeeType().getName());
                }
                yield type.getOnBehalfAmountVnd();
            }
        };
    }

    private String basisOf(Household household, FeeBatchType type, long amount) {
        return switch (type.getCalculationType()) {
            case PER_AREA -> household.getAreaM2() + " m2 x " + type.getUnitPriceVnd() + " VND = " + amount + " VND";
            case PER_VEHICLE -> "Vehicles of household "
                    + sendingVehicles(household).stream()
                            .map(v -> v.getId().toString())
                            .collect(java.util.stream.Collectors.joining(",", "[", "]"))
                    + " x " + type.getUnitPriceVnd() + " VND = " + amount + " VND";
            case PER_HOUSEHOLD -> "Flat amount per household: " + amount + " VND";
            case COLLECTION_ON_BEHALF -> "Collected on behalf amount: " + amount + " VND";
        };
    }

    private FeeBatchType toEntity(FeeBatch batch, FeeBatchTypeRequest request) {
        FeeType feeType = feeTypes.findById(request.feeTypeId())
                .orElseThrow(() -> new EntityNotFoundException("Fee type not found with id: " + request.feeTypeId()));
        if (Boolean.FALSE.equals(feeType.getActive())) {
            throw new InvalidRequestException("Fee type is no longer applied: " + feeType.getName());
        }
        long unitPrice = request.unitPriceVnd() == null ? 0L : request.unitPriceVnd();
        if (unitPrice < 0) {
            throw new InvalidRequestException("Unit price must not be negative");
        }
        if (request.calculationType() == FeeCalculationType.PER_AREA && unitPrice > MAX_AREA_UNIT_PRICE_VND) {
            throw new InvalidRequestException("Area unit price must not exceed 10,000,000 VND per m2 per period");
        }
        if (request.onBehalfAmountVnd() != null && request.onBehalfAmountVnd() > MAX_ITEM_AMOUNT_VND) {
            throw new InvalidRequestException("On-behalf amount exceeds the 100,000,000 VND cap");
        }
        return FeeBatchType.builder()
                .feeBatch(batch)
                .feeType(feeType)
                .calculationType(request.calculationType())
                .unitPriceVnd(request.unitPriceVnd())
                .onBehalfAmountVnd(request.onBehalfAmountVnd())
                .build();
    }

    private String headNameOf(Household household) {
        return residents.findAllByHouseholdId(household.getId()).stream()
                .filter(r -> Boolean.TRUE.equals(r.getIsOwner()))
                .map(Resident::getFullName)
                .findFirst()
                .orElse(household.getOwnerName());
    }

    private FeeBatch load(Integer id) {
        return batches.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Fee batch not found with id: " + id));
    }

    private void requireStatus(FeeBatch batch, FeeBatchStatus expected, String message) {
        if (batch.getStatus() != expected) {
            throw new InvalidRequestException(message);
        }
    }

    private FeeBatchResponse toResponse(FeeBatch batch) {
        List<FeeBatchTypeResponse> types = batchTypes.findAllByFeeBatchId(batch.getId()).stream()
                .map(t -> new FeeBatchTypeResponse(t.getId(), t.getFeeType().getId(), t.getFeeType().getName(),
                        t.getCalculationType(), t.getUnitPriceVnd(), t.getOnBehalfAmountVnd()))
                .toList();
        List<FeeCollection> items = collections.findAllByFeeBatchId(batch.getId()).stream()
                .filter(c -> !Boolean.TRUE.equals(c.getVoided()))
                .toList();
        double total = items.stream().mapToDouble(FeeCollection::getAmount).sum();
        double paid = items.stream().filter(c -> Boolean.TRUE.equals(c.getIsPaid()))
                .mapToDouble(FeeCollection::getAmount).sum();
        long householdCount = items.stream().map(c -> c.getHousehold().getId()).distinct().count();
        return new FeeBatchResponse(batch.getId(), batch.getName(), batch.getPeriod(), batch.getDueDate(),
                batch.getStatus(), types, batch.getReplacesBatchId(), batch.getReplacedByBatchId(),
                total, paid, total - paid, householdCount, batch.getIssuedAt(), batch.getClosedAt(),
                batch.getCreatedAt());
    }
}
