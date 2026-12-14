package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.CreateFeeBatchRequest;
import com.bluemoon.apartment.api.request.FeeBatchTypeRequest;
import com.bluemoon.apartment.api.request.OnBehalfAmountRequest;
import com.bluemoon.apartment.api.response.FeeBatchPreviewResponse;
import com.bluemoon.apartment.api.response.FeeBatchResponse;
import com.bluemoon.apartment.api.response.FeeBatchTypeResponse;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeBatchHouseholdAmount;
import com.bluemoon.apartment.domain.entity.FeeBatchType;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.repository.FeeBatchHouseholdAmountRepository;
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
import com.bluemoon.apartment.domain.vocabulary.VehicleStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Đợt thu theo SRS NV03 (UC032-UC035): soạn nháp cấu hình theo cách tính dự kiến của từng loại
 * (đơn giá diện tích; đơn giá riêng xe máy/ô tô; số tiền thu hộ nhập theo từng hộ), xem trước căn cứ
 * và kiểm tra trùng hộ x loại x kỳ trước phát hành, phát hành chốt snapshot, đóng/hủy đợt và lập đợt
 * thay thế. Tiền làm tròn đến đồng từng khoản; trần đơn giá diện tích 10 triệu/m²/kỳ, trần
 * 100 triệu cho mỗi khoản theo phương tiện/thu hộ; khoản làm tròn về 0₫ không sinh.
 */
@Service
@Transactional
public class FeeBatchService {
    static final long MAX_AREA_UNIT_PRICE_VND = 10_000_000L;
    static final long MAX_VEHICLE_UNIT_PRICE_VND = 100_000_000L;
    static final long MAX_ITEM_AMOUNT_VND = 100_000_000L;
    static final int MAX_NAME_LENGTH = 100;
    static final int MAX_DESCRIPTION_LENGTH = 500;

    private final FeeBatchRepository batches;
    private final FeeBatchTypeRepository batchTypes;
    private final FeeBatchHouseholdAmountRepository householdAmounts;
    private final FeeTypeRepository feeTypes;
    private final FeeCollectionRepository collections;
    private final HouseholdRepository households;
    private final ResidentRepository residents;
    private final VehicleRepository vehicles;
    private final HistoryRecordService history;
    private final com.bluemoon.apartment.domain.repository.InvoiceRepository invoices;
    private final com.bluemoon.apartment.domain.repository.QrTransactionRepository qrTransactions;

    public FeeBatchService(FeeBatchRepository batches, FeeBatchTypeRepository batchTypes,
                           FeeBatchHouseholdAmountRepository householdAmounts, FeeTypeRepository feeTypes,
                           FeeCollectionRepository collections, HouseholdRepository households,
                           ResidentRepository residents, VehicleRepository vehicles) {
        this(batches, batchTypes, householdAmounts, feeTypes, collections, households, residents,
                vehicles, null, null, null);
    }

    public FeeBatchService(FeeBatchRepository batches, FeeBatchTypeRepository batchTypes,
                           FeeBatchHouseholdAmountRepository householdAmounts, FeeTypeRepository feeTypes,
                           FeeCollectionRepository collections, HouseholdRepository households,
                           ResidentRepository residents, VehicleRepository vehicles,
                           HistoryRecordService history) {
        this(batches, batchTypes, householdAmounts, feeTypes, collections, households, residents,
                vehicles, history, null, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public FeeBatchService(FeeBatchRepository batches, FeeBatchTypeRepository batchTypes,
                           FeeBatchHouseholdAmountRepository householdAmounts, FeeTypeRepository feeTypes,
                           FeeCollectionRepository collections, HouseholdRepository households,
                           ResidentRepository residents, VehicleRepository vehicles,
                           HistoryRecordService history,
                           com.bluemoon.apartment.domain.repository.InvoiceRepository invoices,
                           com.bluemoon.apartment.domain.repository.QrTransactionRepository qrTransactions) {
        this.batches = batches;
        this.batchTypes = batchTypes;
        this.householdAmounts = householdAmounts;
        this.feeTypes = feeTypes;
        this.collections = collections;
        this.households = households;
        this.residents = residents;
        this.vehicles = vehicles;
        this.history = history;
        this.invoices = invoices;
        this.qrTransactions = qrTransactions;
    }

    /** C1: ghi vết đợt thu (UC033/UC034) kèm trạng thái/cấu hình chính. */
    private void record(FeeBatch batch, String actionType, String details) {
        if (history != null && batch != null && batch.getId() != null) {
            history.recordAction("FeeBatch", batch.getId(), actionType, details);
        }
    }

    public FeeBatchResponse createDraft(CreateFeeBatchRequest request) {
        List<FeeType> resolved = resolveTypes(request.types(), true);
        Integer replacesBatchId = null;
        if (request.replacesBatchId() != null) {
            // UC033: đợt gốc phải đã phát hành/đã đóng và cùng kỳ với đợt mới.
            FeeBatch original = load(request.replacesBatchId());
            if (original.getStatus() != FeeBatchStatus.ISSUED && original.getStatus() != FeeBatchStatus.CLOSED) {
                throw new InvalidRequestException("Only an issued or closed fee batch can be replaced");
            }
            if (!java.util.Objects.equals(original.getPeriod(), request.period())) {
                throw new InvalidRequestException("Replacement batch must be in the same period as the original batch");
            }
            replacesBatchId = original.getId();
        }
        FeeBatch batch = FeeBatch.builder()
                .name(normalizeName(request.name()))
                .description(normalizeDescription(request.description()))
                .period(request.period())
                .dueDate(request.dueDate())
                .status(FeeBatchStatus.DRAFT)
                .replacesBatchId(replacesBatchId)
                .createdBy(CurrentUser.currentUsername())
                .build();
        FeeBatch saved = batches.save(batch);
        saveConfigurations(saved, request.types(), resolved);
        record(saved, "CREATE", "name: -> " + saved.getName() + "; period: -> " + saved.getPeriod()
                + "; dueDate: -> " + saved.getDueDate() + "; feeTypes: -> " + resolved.size()
                + "; status: -> DRAFT");
        return toResponse(saved);
    }

    public FeeBatchResponse updateDraft(Integer id, CreateFeeBatchRequest request) {
        FeeBatch batch = load(id);
        requireStatus(batch, FeeBatchStatus.DRAFT, "Only a draft fee batch can be updated");
        // C2 (UC034): sửa nháp trên phiên bản đợt cũ bị chặn.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(request.version(), batch.getVersion(), "Fee batch");
        // Đợt nháp đã lưu vẫn giữ được loại đã ngừng áp dụng; ngừng chỉ chặn tạo đợt mới (BR-NV03-01).
        List<FeeType> resolved = resolveTypes(request.types(), false);
        String oldName = batch.getName();
        java.time.YearMonth oldPeriod = batch.getPeriod();
        LocalDate oldDueDate = batch.getDueDate();
        batch.setName(normalizeName(request.name()));
        batch.setDescription(normalizeDescription(request.description()));
        batch.setPeriod(request.period());
        batch.setDueDate(request.dueDate());
        batches.save(batch);
        for (FeeBatchType existing : batchTypes.findAllByFeeBatchId(id)) {
            householdAmounts.deleteAllByFeeBatchTypeId(existing.getId());
        }
        batchTypes.deleteAllByFeeBatchId(id);
        saveConfigurations(batch, request.types(), resolved);
        record(batch, "UPDATE_DRAFT", "name: " + oldName + " -> " + batch.getName()
                + "; period: " + oldPeriod + " -> " + batch.getPeriod()
                + "; dueDate: " + oldDueDate + " -> " + batch.getDueDate()
                + "; feeTypes: -> " + resolved.size());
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

    /**
     * UC032: lọc theo kỳ thu (MM/YYYY, khớp đúng), trạng thái đợt và khoảng hạn nộp;
     * sắp kỳ giảm dần rồi thời điểm tạo giảm dần. Đợt nháp/đã huỷ soạn có totalsAvailable=false.
     */
    @Transactional(readOnly = true)
    public List<FeeBatchResponse> listFiltered(String period, FeeBatchStatus status,
                                               java.time.LocalDate dueFrom, java.time.LocalDate dueTo) {
        if (dueFrom != null && dueTo != null && dueTo.isBefore(dueFrom)) {
            throw new InvalidRequestException("Due date to must not be before due date from");
        }
        YearMonth periodFilter = parsePeriod(period);
        return batches.findAll().stream()
                .filter(b -> periodFilter == null || periodFilter.equals(b.getPeriod()))
                .filter(b -> status == null || status == b.getStatus())
                .filter(b -> dueFrom == null || (b.getDueDate() != null && !b.getDueDate().isBefore(dueFrom)))
                .filter(b -> dueTo == null || (b.getDueDate() != null && !b.getDueDate().isAfter(dueTo)))
                .sorted(Comparator.comparing(FeeBatch::getPeriod,
                                Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(FeeBatch::getCreatedAt,
                                Comparator.nullsLast(Comparator.reverseOrder())))
                .map(this::toResponse)
                .toList();
    }

    private static YearMonth parsePeriod(String period) {
        if (period == null || period.isBlank()) {
            return null;
        }
        String value = period.trim();
        try {
            return YearMonth.parse(value, DateTimeFormatter.ofPattern("MM/yyyy"));
        } catch (RuntimeException ignored) {
            try {
                return YearMonth.parse(value);
            } catch (RuntimeException e) {
                throw new InvalidRequestException("Period must be in MM/YYYY format");
            }
        }
    }

    /** UC033 bước 5: xem trước căn cứ tính từng khoản sẽ sinh và xung đột trùng lặp, chưa lưu khoản thu nào. */
    @Transactional(readOnly = true)
    public FeeBatchPreviewResponse preview(Integer id) {
        FeeBatch batch = load(id);
        // UC033: xem trước nêu cả lý do hộ không sinh khoản (gồm hộ đã kết thúc cư trú).
        return computePreview(batch, households.findAll());
    }

    public FeeBatchResponse issue(Integer id) {
        FeeBatch batch = load(id);
        requireStatus(batch, FeeBatchStatus.DRAFT, "Only a draft fee batch can be issued");
        List<FeeType> configuredTypes = resolveTypesForBatch(batch);
        List<Household> activeHouseholds = activeHouseholds();
        validateForIssue(batch, configuredTypes, activeHouseholds);
        // C2 (UC034): kiểm lại đợt còn nháp ngay trước khi sinh khoản thu.
        requireStatus(load(id), FeeBatchStatus.DRAFT, "Only a draft fee batch can be issued");

        // C3 (UC034): đợt thay thế chỉ vô hiệu khoản chưa nộp của đợt gốc cùng lúc phát hành (không phải
        // khi tạo nháp thay thế); tiền kiện trên hoá đơn/QR chưa kết thúc của đợt gốc chặn phát hành.
        FeeBatch replacedBatch = null;
        int voidedUnpaidCount = 0;
        if (batch.getReplacesBatchId() != null) {
            replacedBatch = load(batch.getReplacesBatchId());
            requireReplaceable(replacedBatch);
            for (FeeCollection collection : collections.findAllByFeeBatchId(replacedBatch.getId())) {
                if (!Boolean.TRUE.equals(collection.getIsPaid()) && !Boolean.TRUE.equals(collection.getVoided())) {
                    collection.setVoided(true);
                    collection.setVoidReason("Replaced by fee batch " + batch.getId());
                    collections.save(collection);
                    voidedUnpaidCount++;
                }
            }
        }

        FeeBatchPreviewResponse preview = computePreview(batch, activeHouseholds);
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
        record(batch, "ISSUE", "status: DRAFT -> ISSUED; items: -> " + preview.rows().size()
                + "; households: -> " + preview.householdCount() + "; totalVnd: -> " + preview.totalAmountVnd()
                + (replacedBatch == null ? "" : "; voidedUnpaidFromReplaced: -> " + voidedUnpaidCount));
        if (replacedBatch != null) {
            // C3 (UC034): đợt gốc đóng cùng lúc đợt thay thế phát hành.
            replacedBatch.setStatus(FeeBatchStatus.CLOSED);
            replacedBatch.setClosedAt(LocalDateTime.now());
            replacedBatch.setReplacedByBatchId(batch.getId());
            batches.save(replacedBatch);
            record(replacedBatch, "REPLACED",
                    "status: -> CLOSED; replacedByBatchId: -> " + batch.getId()
                            + "; voidedUnpaid: -> " + voidedUnpaidCount);
        }
        return toResponse(batch);
    }

    /**
     * C3 (UC034): đợt gốc không thay thế được khi còn vướng tiền — hoá đơn chưa huỷ còn khoản
     * chưa nộp hoặc giao dịch QR chưa kết thúc trên hoá đơn của đợt gốc.
     */
    private void requireReplaceable(FeeBatch oldBatch) {
        if (invoices == null || qrTransactions == null) {
            return; // khởi tạo cũ trong unit test không có kho hoá đơn/QR: bỏ qua kiểm phụ trợ này
        }
        for (com.bluemoon.apartment.domain.entity.Invoice invoice
                : invoices.findAllByFeeBatchId(oldBatch.getId())) {
            if (invoice.getStatus() == com.bluemoon.apartment.domain.vocabulary.InvoiceStatus.CANCELLED) {
                continue;
            }
            boolean openQr = !qrTransactions.findAllByInvoiceIdAndStatusIn(invoice.getId(),
                    java.util.Set.of(com.bluemoon.apartment.domain.vocabulary.QrTransactionStatus.PENDING,
                            com.bluemoon.apartment.domain.vocabulary.QrTransactionStatus.NEEDS_PROCESSING))
                    .isEmpty();
            if (openQr) {
                throw new InvalidRequestException("Cannot replace fee batch: invoice " + invoice.getCode()
                        + " has an unfinished QR transaction");
            }
            boolean hasUnpaid = collections.findAllByFeeBatchId(oldBatch.getId()).stream()
                    .anyMatch(c -> c.getHousehold().getId().equals(invoice.getHousehold().getId())
                            && !Boolean.TRUE.equals(c.getIsPaid()) && !Boolean.TRUE.equals(c.getVoided()));
            if (hasUnpaid) {
                throw new InvalidRequestException("Cannot replace fee batch: invoice " + invoice.getCode()
                        + " is still active with unpaid items");
            }
        }
    }

    public FeeBatchResponse close(Integer id) {
        FeeBatch batch = load(id);
        requireStatus(batch, FeeBatchStatus.ISSUED, "Only an issued fee batch can be closed");
        batch.setStatus(FeeBatchStatus.CLOSED);
        batch.setClosedAt(LocalDateTime.now());
        batches.save(batch);
        record(batch, "CLOSE", "status: ISSUED -> CLOSED");
        return toResponse(batch);
    }

    /** UC034: hủy đợt đang soạn (tách bạch với đã đóng). */
    public FeeBatchResponse cancelDraft(Integer id) {
        FeeBatch batch = load(id);
        requireStatus(batch, FeeBatchStatus.DRAFT, "Only a draft fee batch can be cancelled");
        batch.setStatus(FeeBatchStatus.DRAFT_CANCELLED);
        batches.save(batch);
        record(batch, "CANCEL_DRAFT", "status: DRAFT -> DRAFT_CANCELLED");
        return toResponse(batch);
    }

    /**
     * UC034: sửa sai sau phát hành — lập đợt thay thế ở trạng thái soạn từ cấu hình đợt cũ.
     * Đợt gốc chỉ đóng và khoản chưa nộp chỉ vô hiệu cùng lúc phát hành đợt thay thế (xem issue()).
     */
    public FeeBatchResponse replace(Integer id) {
        FeeBatch old = load(id);
        if (old.getStatus() != FeeBatchStatus.ISSUED && old.getStatus() != FeeBatchStatus.CLOSED) {
            throw new InvalidRequestException("Only an issued or closed fee batch can be replaced");
        }
        FeeBatch replacement = FeeBatch.builder()
                .name(old.getName())
                .description(old.getDescription())
                .period(old.getPeriod())
                .dueDate(old.getDueDate())
                .status(FeeBatchStatus.DRAFT)
                .replacesBatchId(old.getId())
                .createdBy(CurrentUser.currentUsername())
                .build();
        FeeBatch savedReplacement = batches.save(replacement);
        for (FeeBatchType oldType : batchTypes.findAllByFeeBatchId(old.getId())) {
            FeeBatchType newType = batchTypes.save(FeeBatchType.builder()
                    .feeBatch(savedReplacement)
                    .feeType(oldType.getFeeType())
                    .calculationType(oldType.getCalculationType())
                    .unitPriceVnd(oldType.getUnitPriceVnd())
                    .motorbikePriceVnd(oldType.getMotorbikePriceVnd())
                    .carPriceVnd(oldType.getCarPriceVnd())
                    .build());
            for (FeeBatchHouseholdAmount amount : householdAmounts.findAllByFeeBatchTypeId(oldType.getId())) {
                householdAmounts.save(FeeBatchHouseholdAmount.builder()
                        .feeBatchType(newType)
                        .household(amount.getHousehold())
                        .amountVnd(amount.getAmountVnd())
                        .build());
            }
        }
        // C3 (UC034): tạo nháp thay thế KHÔNG vô hiệu khoản chưa nộp và KHÔNG đóng đợt gốc —
        // hai việc đó xảy ra cùng lúc phát hành đợt thay thế trong issue().
        record(savedReplacement, "CREATE_REPLACEMENT",
                "replacesBatchId: -> " + old.getId() + "; status: -> DRAFT");
        return toResponse(savedReplacement);
    }

    private FeeBatchPreviewResponse computePreview(FeeBatch batch, List<Household> activeHouseholds) {
        List<FeeBatchType> types = batchTypes.findAllByFeeBatchId(batch.getId());
        if (types.isEmpty()) {
            throw new InvalidRequestException("Fee batch has no fee types configured");
        }
        Set<Integer> householdsInBatch = new HashSet<>();
        List<FeeBatchPreviewResponse.Row> rows = new ArrayList<>();
        List<String> conflicts = new ArrayList<>();
        List<FeeBatchPreviewResponse.SkippedRow> skipped = new ArrayList<>();

        for (Household household : activeHouseholds) {
            boolean householdActive = household.getStatus() == null
                    || household.getStatus() == HouseholdStatus.ACTIVE;
            for (FeeBatchType type : types) {
                if (!householdActive) {
                    skipped.add(new FeeBatchPreviewResponse.SkippedRow(household.getId(),
                            household.getHouseholdCode(), household.getApartmentNumber(),
                            type.getFeeType().getId(), type.getFeeType().getName(),
                            "Hộ đã kết thúc; không sinh Khoản thu"));
                    continue;
                }
                long amount = amountFor(household, type);
                if (amount == 0) {
                    // ô trống thu hộ / không có xe / làm tròn về 0₫: không sinh Khoản thu (UC033 nêu lý do ở preview)
                    skipped.add(new FeeBatchPreviewResponse.SkippedRow(household.getId(),
                            household.getHouseholdCode(), household.getApartmentNumber(),
                            type.getFeeType().getId(), type.getFeeType().getName(),
                            zeroAmountReason(type)));
                    continue;
                }
                if (type.getCalculationType() != FeeCalculationType.PER_AREA && amount > MAX_ITEM_AMOUNT_VND) {
                    throw new InvalidRequestException(
                            "Khoản thu vượt trần 100.000.000 ₫ cho hộ "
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
                    skipped.add(new FeeBatchPreviewResponse.SkippedRow(household.getId(),
                            household.getHouseholdCode(), household.getApartmentNumber(),
                            type.getFeeType().getId(), type.getFeeType().getName(),
                            "Đã nộp ở đợt gốc bị thay thế; giữ nguyên ở đợt cũ, không lập lại"));
                    continue;
                }
                // C3 (UC034): khoản chưa nộp của đợt gốc sẽ bị vô hiệu cùng lúc phát hành đợt thay thế
                // nên không còn là xung đột trùng lặp nữa.
                boolean allFromReplacedBatch = batch.getReplacesBatchId() != null && !existing.isEmpty()
                        && existing.stream().allMatch(c -> c.getFeeBatch() != null
                                && batch.getReplacesBatchId().equals(c.getFeeBatch().getId()));
                if (allFromReplacedBatch) {
                    skipped.add(new FeeBatchPreviewResponse.SkippedRow(household.getId(),
                            household.getHouseholdCode(), household.getApartmentNumber(),
                            type.getFeeType().getId(), type.getFeeType().getName(),
                            "Khoản chưa nộp của đợt gốc sẽ bị vô hiệu khi phát hành đợt này"));
                    continue;
                }
                if (!existing.isEmpty()) {
                    conflicts.add("Hộ " + household.getHouseholdCode() + " đã có Khoản thu loại "
                            + type.getFeeType().getName() + " trong kỳ " + batch.getPeriod());
                    continue;
                }
                rows.add(new FeeBatchPreviewResponse.Row(household.getId(), household.getHouseholdCode(),
                        household.getApartmentNumber(), type.getFeeType().getId(), type.getFeeType().getName(),
                        amount, basisOf(household, type, amount)));
                householdsInBatch.add(household.getId());
            }
        }
        long total = rows.stream().mapToLong(FeeBatchPreviewResponse.Row::amountVnd).sum();
        return new FeeBatchPreviewResponse(batch.getId(), rows, conflicts, total, householdsInBatch.size(),
                skipped);
    }

    private String zeroAmountReason(FeeBatchType type) {
        return switch (type.getCalculationType()) {
            case PER_AREA -> "Số tiền làm tròn về 0 ₫ (diện tích × đơn giá)";
            case PER_VEHICLE -> "Hộ không có phương tiện đang gửi";
            case COLLECTION_ON_BEHALF -> "Chưa cấu hình số tiền thu hộ cho hộ này";
        };
    }

    /** UC033 bước 4/7: phát hành bắt buộc đủ cấu hình cho loại áp dụng và hạn nộp không trước ngày phát hành. */
    private void validateForIssue(FeeBatch batch, List<FeeType> configuredTypes, List<Household> activeHouseholds) {
        if (batch.getDueDate() == null) {
            throw new InvalidRequestException("Due date is required when issuing a fee batch");
        }
        if (batch.getDueDate().isBefore(LocalDate.now())) {
            throw new InvalidRequestException("Due date must not be before the issue date");
        }
        for (FeeBatchType type : batchTypes.findAllByFeeBatchId(batch.getId())) {
            if (type.getCalculationType() == FeeCalculationType.PER_AREA && type.getUnitPriceVnd() == null) {
                throw new InvalidRequestException("Area unit price is required for fee type "
                        + type.getFeeType().getName());
            }
            if (type.getCalculationType() == FeeCalculationType.PER_VEHICLE) {
                Set<VehicleType> present = vehiclesPresent(activeHouseholds);
                if (present.contains(VehicleType.MOTORBIKE) && type.getMotorbikePriceVnd() == null) {
                    throw new InvalidRequestException("Motorbike unit price is required for fee type "
                            + type.getFeeType().getName());
                }
                if (present.contains(VehicleType.CAR) && type.getCarPriceVnd() == null) {
                    throw new InvalidRequestException("Car unit price is required for fee type "
                            + type.getFeeType().getName());
                }
            }
        }
        if (configuredTypes.isEmpty()) {
            throw new InvalidRequestException("Fee batch has no fee types configured");
        }
    }

    private Set<VehicleType> vehiclesPresent(List<Household> activeHouseholds) {
        Set<VehicleType> present = new HashSet<>();
        for (Household household : activeHouseholds) {
            for (Vehicle vehicle : sendingVehicles(household)) {
                present.add(vehicle.getType());
            }
        }
        return present;
    }

    /** Xe đang gửi của hộ (SRS NV05: chỉ xe đang gửi mới tính phí; bản ghi cũ không trạng thái dựa isActive). */
    private List<Vehicle> sendingVehicles(Household household) {
        return vehicles.findAllByHouseholdId(household.getId()).stream()
                .filter(v -> v.getStatus() == VehicleStatus.SENDING
                        || (v.getStatus() == null && Boolean.TRUE.equals(v.getIsActive())))
                .toList();
    }

    private long amountFor(Household household, FeeBatchType type) {
        return switch (type.getCalculationType()) {
            case PER_AREA -> Math.round((household.getAreaM2() == null ? 0 : household.getAreaM2())
                    * (type.getUnitPriceVnd() == null ? 0L : type.getUnitPriceVnd()));
            case PER_VEHICLE -> sendingVehicles(household).stream()
                    .mapToLong(vehicle -> vehiclePrice(type, vehicle.getType()))
                    .sum();
            case COLLECTION_ON_BEHALF -> householdAmounts.findAllByFeeBatchTypeId(type.getId()).stream()
                    .filter(a -> a.getHousehold() != null && a.getHousehold().getId().equals(household.getId()))
                    .mapToLong(FeeBatchHouseholdAmount::getAmountVnd)
                    .findFirst()
                    .orElse(0L);
        };
    }

    private long vehiclePrice(FeeBatchType type, VehicleType vehicleType) {
        Long price = vehicleType == VehicleType.MOTORBIKE ? type.getMotorbikePriceVnd() : type.getCarPriceVnd();
        return price == null ? 0L : price;
    }

    private String basisOf(Household household, FeeBatchType type, long amount) {
        return switch (type.getCalculationType()) {
            case PER_AREA -> formatVnd(household.getAreaM2()) + " m² × " + formatVnd(type.getUnitPriceVnd()) + "/m²/kỳ = " + formatVnd(amount);
            case PER_VEHICLE -> "Vehicles: " + sendingVehicles(household).stream()
                    .map(v -> v.getLicensePlate() + " (" + vehicleTypeLabel(v.getType()) + ") "
                            + formatVnd(vehiclePrice(type, v.getType())))
                    .collect(Collectors.joining("; "))
                    + " = " + amount + " VND";
            case COLLECTION_ON_BEHALF -> "Số tiền thu hộ đã nhập: " + formatVnd(amount);
        };
    }


    private static String vehicleTypeLabel(com.bluemoon.apartment.domain.vocabulary.VehicleType type) {
        return type == com.bluemoon.apartment.domain.vocabulary.VehicleType.MOTORBIKE ? "xe máy" : "ô tô";
    }

    private static String formatVnd(Number value) {
        if (value == null) return "0 ₫";
        return java.text.NumberFormat.getNumberInstance(java.util.Locale.forLanguageTag("vi-VN")).format(value) + " ₫";
    }

    private List<Household> activeHouseholds() {
        return households.findAll().stream()
                .filter(h -> h.getStatus() == null || h.getStatus() == HouseholdStatus.ACTIVE)
                .toList();
    }

    private List<FeeType> resolveTypesForBatch(FeeBatch batch) {
        return batchTypes.findAllByFeeBatchId(batch.getId()).stream()
                .map(FeeBatchType::getFeeType)
                .toList();
    }

    /**
     * Chuẩn hoá + kiểm tra cấu hình đã nhập. Lưu nháp chỉ kiểm giá trị đã nhập (dương, trong trần);
     * chưa bắt buộc đủ cấu hình — việc đó kiểm khi phát hành.
     */
    private List<FeeType> resolveTypes(List<FeeBatchTypeRequest> requests, boolean requireActive) {
        if (requests == null || requests.isEmpty()) {
            throw new InvalidRequestException("Fee batch must contain at least one fee type");
        }
        List<FeeType> resolved = new ArrayList<>();
        Set<Integer> seenFeeTypes = new HashSet<>();
        for (FeeBatchTypeRequest request : requests) {
            if (request == null || request.feeTypeId() == null) {
                throw new InvalidRequestException("Fee type ID cannot be null");
            }
            if (!seenFeeTypes.add(request.feeTypeId())) {
                throw new InvalidRequestException("Each fee type may be configured at most once per fee batch");
            }
            FeeType feeType = feeTypes.findById(request.feeTypeId())
                    .orElseThrow(() -> new EntityNotFoundException(
                            "Fee type not found with id: " + request.feeTypeId()));
            if (requireActive && Boolean.FALSE.equals(feeType.getActive())) {
                throw new InvalidRequestException("Fee type is no longer applied: " + feeType.getName());
            }
            if (feeType.getCalculationType() == null) {
                throw new InvalidRequestException("Fee type has no calculation type: " + feeType.getName());
            }
            validateConfiguration(feeType, request);
            resolved.add(feeType);
        }
        return resolved;
    }

    private void validateConfiguration(FeeType feeType, FeeBatchTypeRequest request) {
        switch (feeType.getCalculationType()) {
            case PER_AREA -> requirePriceInRange(request.unitPriceVnd(), MAX_AREA_UNIT_PRICE_VND,
                    "Area unit price", "10,000,000 VND per m2 per period");
            case PER_VEHICLE -> {
                requirePriceInRange(request.motorbikePriceVnd(), MAX_VEHICLE_UNIT_PRICE_VND,
                        "Motorbike unit price", "100,000,000 VND per vehicle");
                requirePriceInRange(request.carPriceVnd(), MAX_VEHICLE_UNIT_PRICE_VND,
                        "Car unit price", "100,000,000 VND per vehicle");
            }
            case COLLECTION_ON_BEHALF -> validateOnBehalfAmounts(feeType, request.onBehalfAmounts());
        }
    }

    private void requirePriceInRange(Long price, long max, String label, String capLabel) {
        if (price == null) {
            return; // lưu nháp được phép để trống, phát hành kiểm lại
        }
        if (price <= 0) {
            throw new InvalidRequestException(label + " must be greater than 0");
        }
        if (price > max) {
            throw new InvalidRequestException(label + " must not exceed " + capLabel);
        }
    }

    private void validateOnBehalfAmounts(FeeType feeType, List<OnBehalfAmountRequest> amounts) {
        if (amounts == null) {
            return;
        }
        Set<Integer> seenHouseholds = new HashSet<>();
        for (OnBehalfAmountRequest amount : amounts) {
            if (amount == null || amount.householdId() == null) {
                throw new InvalidRequestException("Household ID cannot be null for on-behalf amount of fee type "
                        + feeType.getName());
            }
            if (!seenHouseholds.add(amount.householdId())) {
                throw new InvalidRequestException("On-behalf amount is configured more than once for household "
                        + amount.householdId() + " and fee type " + feeType.getName());
            }
            if (amount.amountVnd() == null || amount.amountVnd() <= 0) {
                throw new InvalidRequestException("On-behalf amount must be greater than 0");
            }
            if (amount.amountVnd() > MAX_ITEM_AMOUNT_VND) {
                throw new InvalidRequestException("On-behalf amount exceeds the 100,000,000 VND cap");
            }
            if (!households.existsById(amount.householdId())) {
                throw new EntityNotFoundException("Household not found with id: " + amount.householdId());
            }
        }
    }

    private void saveConfigurations(FeeBatch batch, List<FeeBatchTypeRequest> requests, List<FeeType> resolved) {
        for (int i = 0; i < requests.size(); i++) {
            FeeBatchTypeRequest request = requests.get(i);
            FeeType feeType = resolved.get(i);
            FeeCalculationType calculationType = feeType.getCalculationType();
            FeeBatchType saved = batchTypes.save(FeeBatchType.builder()
                    .feeBatch(batch)
                    .feeType(feeType)
                    .calculationType(calculationType)
                    .unitPriceVnd(calculationType == FeeCalculationType.PER_AREA ? request.unitPriceVnd() : null)
                    .motorbikePriceVnd(calculationType == FeeCalculationType.PER_VEHICLE
                            ? request.motorbikePriceVnd() : null)
                    .carPriceVnd(calculationType == FeeCalculationType.PER_VEHICLE
                            ? request.carPriceVnd() : null)
                    .build());
            if (calculationType == FeeCalculationType.COLLECTION_ON_BEHALF && request.onBehalfAmounts() != null) {
                Map<Integer, Household> loadedHouseholds = new HashMap<>();
                for (OnBehalfAmountRequest amount : request.onBehalfAmounts()) {
                    Household household = loadedHouseholds.computeIfAbsent(amount.householdId(),
                            id -> households.findById(id).orElseThrow());
                    householdAmounts.save(FeeBatchHouseholdAmount.builder()
                            .feeBatchType(saved)
                            .household(household)
                            .amountVnd(amount.amountVnd())
                            .build());
                }
            }
        }
    }

    private String normalizeName(String name) {
        String trimmed = name == null ? null : name.trim();
        if (trimmed != null && trimmed.length() > MAX_NAME_LENGTH) {
            throw new InvalidRequestException("Fee batch name must not exceed 100 characters");
        }
        return trimmed == null || trimmed.isEmpty() ? null : trimmed;
    }

    private String normalizeDescription(String description) {
        String trimmed = description == null ? null : description.trim();
        if (trimmed != null && trimmed.length() > MAX_DESCRIPTION_LENGTH) {
            throw new InvalidRequestException("Fee batch description must not exceed 500 characters");
        }
        return trimmed == null || trimmed.isEmpty() ? null : trimmed;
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
                        t.getCalculationType(), t.getUnitPriceVnd(), t.getMotorbikePriceVnd(), t.getCarPriceVnd(),
                        toOnBehalfAmounts(t)))
                .toList();
        List<FeeCollection> items = collections.findAllByFeeBatchId(batch.getId()).stream()
                .filter(c -> !Boolean.TRUE.equals(c.getVoided()))
                .toList();
        double total = items.stream().mapToDouble(FeeCollection::getAmount).sum();
        double paid = items.stream().filter(c -> Boolean.TRUE.equals(c.getIsPaid()))
                .mapToDouble(FeeCollection::getAmount).sum();
        long householdCount = items.stream().map(c -> c.getHousehold().getId()).distinct().count();
        boolean totalsAvailable = batch.getStatus() == FeeBatchStatus.ISSUED
                || batch.getStatus() == FeeBatchStatus.CLOSED;
        String replacesName = batch.getReplacesBatchId() == null ? null
                : batches.findById(batch.getReplacesBatchId()).map(FeeBatch::getName).orElse(null);
        String replacedByName = batch.getReplacedByBatchId() == null ? null
                : batches.findById(batch.getReplacedByBatchId()).map(FeeBatch::getName).orElse(null);
        return new FeeBatchResponse(batch.getId(), batch.getName(), batch.getDescription(), batch.getPeriod(),
                batch.getDueDate(), batch.getStatus(), types, batch.getReplacesBatchId(),
                batch.getReplacedByBatchId(), total, paid, total - paid, householdCount, batch.getIssuedAt(),
                batch.getClosedAt(), batch.getCreatedAt(), totalsAvailable, replacesName, replacedByName,
                batch.getVersion());
    }

    private List<FeeBatchTypeResponse.OnBehalfAmount> toOnBehalfAmounts(FeeBatchType type) {
        if (type.getCalculationType() != FeeCalculationType.COLLECTION_ON_BEHALF) {
            return List.of();
        }
        return householdAmounts.findAllByFeeBatchTypeId(type.getId()).stream()
                .map(a -> new FeeBatchTypeResponse.OnBehalfAmount(a.getHousehold().getId(),
                        a.getHousehold().getHouseholdCode(), a.getAmountVnd()))
                .toList();
    }
}
