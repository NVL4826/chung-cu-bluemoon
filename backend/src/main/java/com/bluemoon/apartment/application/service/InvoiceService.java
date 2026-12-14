package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.CancelInvoiceRequest;
import com.bluemoon.apartment.api.request.CreateInvoiceRequest;
import com.bluemoon.apartment.api.response.FeeCollectionResponse;
import com.bluemoon.apartment.api.response.InvoiceCandidateRow;
import com.bluemoon.apartment.api.response.InvoiceResponse;
import com.bluemoon.apartment.api.response.PaymentResponse;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Invoice;
import com.bluemoon.apartment.domain.repository.FeeBatchRepository;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.PaymentRecord;
import com.bluemoon.apartment.domain.entity.QrTransaction;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.InvoiceRepository;
import com.bluemoon.apartment.domain.repository.PaymentItemRepository;
import com.bluemoon.apartment.domain.repository.PaymentRecordRepository;
import com.bluemoon.apartment.domain.repository.QrTransactionRepository;
import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;
import com.bluemoon.apartment.domain.vocabulary.InvoiceStatus;
import com.bluemoon.apartment.domain.vocabulary.PaymentStatus;
import com.bluemoon.apartment.domain.vocabulary.QrTransactionStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Hoá đơn theo hộ trong đợt thu (SRS NV04/UC039-040): tối đa một hoá đơn chưa huỷ cho mỗi
 * hộ trong đợt, lập lại được sau khi huỷ; huỷ hoá đơn có lý do (chỉ BQT xem ở UC040)
 * và bị khóa khi còn ghi nhận nộp hiệu lực hoặc giao dịch QR chưa kết thúc.
 */
@Service
@Transactional
public class InvoiceService {
    private final InvoiceRepository invoices;
    private final FeeBatchRepository batches;
    private final HouseholdRepository households;
    private final FeeCollectionRepository collections;
    private final PaymentRecordRepository payments;
    private final PaymentItemRepository paymentItems;
    private final QrTransactionRepository qrTransactions;
    private final AccountScope accountScope;
    private final DonationRepository donations;
    private final HistoryRecordService history;

    public InvoiceService(InvoiceRepository invoices, FeeBatchRepository batches,
                          HouseholdRepository households, FeeCollectionRepository collections,
                          PaymentRecordRepository payments, PaymentItemRepository paymentItems,
                          QrTransactionRepository qrTransactions, AccountScope accountScope) {
        this(invoices, batches, households, collections, payments, paymentItems, qrTransactions,
                accountScope, null, null);
    }

    public InvoiceService(InvoiceRepository invoices, FeeBatchRepository batches,
                          HouseholdRepository households, FeeCollectionRepository collections,
                          PaymentRecordRepository payments, PaymentItemRepository paymentItems,
                          QrTransactionRepository qrTransactions, AccountScope accountScope,
                          DonationRepository donations) {
        this(invoices, batches, households, collections, payments, paymentItems, qrTransactions,
                accountScope, donations, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public InvoiceService(InvoiceRepository invoices, FeeBatchRepository batches,
                          HouseholdRepository households, FeeCollectionRepository collections,
                          PaymentRecordRepository payments, PaymentItemRepository paymentItems,
                          QrTransactionRepository qrTransactions, AccountScope accountScope,
                          DonationRepository donations, HistoryRecordService history) {
        this.invoices = invoices;
        this.batches = batches;
        this.households = households;
        this.collections = collections;
        this.payments = payments;
        this.paymentItems = paymentItems;
        this.qrTransactions = qrTransactions;
        this.accountScope = accountScope;
        this.donations = donations;
        this.history = history;
    }

    /** C1: ghi vết hoá đơn (UC039) kèm mã/số tiền/lý do huỷ. */
    private void record(Invoice invoice, String actionType, String details) {
        if (history != null && invoice != null && invoice.getId() != null) {
            history.recordAction("Invoice", invoice.getId(), actionType, details);
        }
    }

    public InvoiceResponse create(CreateInvoiceRequest request) {
        FeeBatch batch = batches.findById(request.feeBatchId())
                .orElseThrow(() -> new EntityNotFoundException("Fee batch not found with id: " + request.feeBatchId()));
        Household household = households.findById(request.householdId())
                .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + request.householdId()));
        if (batch.getStatus() == FeeBatchStatus.DRAFT || batch.getStatus() == FeeBatchStatus.DRAFT_CANCELLED) {
            throw new InvalidRequestException("Invoices can only be created for an issued fee batch");
        }
        // Optimistic lock (UC039): đợt thu đã thay đổi so với lúc xem danh sách ứng viên thì tải lại.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(
                request.batchVersion(), batch.getVersion(), "Fee batch");
        if (invoices.existsByFeeBatchIdAndHouseholdIdAndStatusNot(
                batch.getId(), household.getId(), InvoiceStatus.CANCELLED)) {
            throw new InvalidRequestException("Household already has an active invoice in this fee batch");
        }
        List<FeeCollection> items = activeItems(batch, household);
        if (items.isEmpty()) {
            throw new InvalidRequestException("Household has no fee items in this fee batch");
        }
        double total = items.stream().mapToDouble(FeeCollection::getAmount).sum();
        // Kiểm lại tối đa một hoá đơn chưa huỷ/hộ/đợt ngay trước khi lưu.
        if (invoices.existsByFeeBatchIdAndHouseholdIdAndStatusNot(
                batch.getId(), household.getId(), InvoiceStatus.CANCELLED)) {
            throw new InvalidRequestException("Household already has an active invoice in this fee batch");
        }
        Invoice saved = invoices.save(Invoice.builder()
                .code(newCode())
                .feeBatch(batch)
                .household(household)
                .status(InvoiceStatus.UNPAID)
                .totalAmount(total)
                .createdBy(CurrentUser.currentUsername())
                .build());
        record(saved, "CREATE", "code: -> " + saved.getCode() + "; feeBatchId: -> " + batch.getId()
                + "; householdId: -> " + household.getId() + "; totalAmount: -> " + total
                + "; items: -> " + items.size());
        return toResponse(saved);
    }

    public InvoiceResponse cancel(Integer id, CancelInvoiceRequest request) {
        Invoice invoice = load(id);
        // Optimistic lock (UC039/UC040): huỷ hoá đơn trên phiên bản cũ bị chặn (đã có ghi nhận nộp mới...).
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(
                request.version(), invoice.getVersion(), "Invoice");
        if (invoice.getStatus() == InvoiceStatus.CANCELLED) {
            throw new InvalidRequestException("Invoice has already been cancelled");
        }
        if (payments.existsByInvoiceIdAndStatus(invoice.getId(), PaymentStatus.EFFECTIVE)) {
            throw new InvalidRequestException("Cannot cancel an invoice with effective payments");
        }
        boolean openQr = !qrTransactions.findAllByInvoiceIdAndStatusIn(invoice.getId(),
                Set.of(QrTransactionStatus.PENDING, QrTransactionStatus.NEEDS_PROCESSING)).isEmpty();
        if (openQr) {
            throw new InvalidRequestException("Cannot cancel an invoice with an unfinished QR transaction");
        }
        invoice.setStatus(InvoiceStatus.CANCELLED);
        invoice.setCancelledReason(request.reason().trim());
        invoice.setCancelledBy(CurrentUser.currentUsername());
        invoice.setCancelledAt(LocalDateTime.now());
        Invoice saved = invoices.save(invoice);
        record(saved, "CANCEL", "status: -> CANCELLED; reason: " + saved.getCancelledReason());
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public InvoiceResponse getById(Integer id) {
        Invoice invoice = load(id);
        accountScope.requireHouseholdAccess(invoice.getHousehold().getId());
        // UC040 chi tiết: kèm mục chưa lập hoá đơn, phần đóng góp của hộ và lịch sử huỷ (BQT).
        return toResponse(invoice, true);
    }

    @Transactional(readOnly = true)
    public List<InvoiceResponse> listByHousehold(Integer householdId) {
        accountScope.requireHouseholdAccess(householdId);
        if (!households.existsById(householdId)) {
            throw new EntityNotFoundException("Household not found with id: " + householdId);
        }
        boolean admin = accountScope.isAdmin();
        return invoices.findAllByHouseholdId(householdId).stream()
                .filter(i -> admin || i.getStatus() != InvoiceStatus.CANCELLED)
                .map(this::toResponse).toList();
    }

    /** UC040 luồng 2a: hộ chưa chọn hóa đơn vẫn xem được Khoản chưa lập hóa đơn + Đóng góp của hộ mình. */
    @Transactional(readOnly = true)
    public com.bluemoon.apartment.api.response.InvoiceHouseholdOverviewResponse myOverview() {
        Household household = accountScope.requireHousehold();
        return new com.bluemoon.apartment.api.response.InvoiceHouseholdOverviewResponse(
                unpaidNotInvoicedItems(household.getId()), householdDonationViews(household.getId()));
    }

    /** UC040: danh sách hoá đơn có lọc kỳ/đợt/hộ/trạng thái, mới nhất trước. */
    @Transactional(readOnly = true)
    public List<InvoiceResponse> list(Integer feeBatchId, Integer householdId, InvoiceStatus status) {
        Integer scopedHousehold = householdId;
        if (!accountScope.isAdmin()) {
            Household own = accountScope.requireHousehold();
            if (householdId != null && !own.getId().equals(householdId)) {
                throw new InvalidRequestException("Resource does not belong to your household");
            }
            scopedHousehold = own.getId();
        }
        final Integer filterHousehold = scopedHousehold;
        boolean admin = accountScope.isAdmin();
        return invoices.findAll().stream()
                .filter(i -> admin || i.getStatus() != InvoiceStatus.CANCELLED)
                .filter(i -> feeBatchId == null || i.getFeeBatch().getId().equals(feeBatchId))
                .filter(i -> filterHousehold == null || i.getHousehold().getId().equals(filterHousehold))
                .filter(i -> status == null || i.getStatus() == status)
                .sorted(java.util.Comparator
                        .comparing((Invoice i) -> i.getFeeBatch().getPeriod(),
                                java.util.Comparator.nullsLast(java.util.Comparator.reverseOrder()))
                        .thenComparing(Invoice::getCreatedAt,
                                java.util.Comparator.nullsLast(java.util.Comparator.reverseOrder())))
                .map(this::toResponse)
                .toList();
    }

    /**
     * UC039 bước 2: danh sách hộ có Khoản thu trong đợt kèm khả năng (a)/(b)/(c) để chọn lập hoá đơn;
     * lọc theo số căn/chủ hộ snapshot. Đợt soạn nháp/đã huỷ soạn không lập được (chưa từng phát hành).
     */
    @Transactional(readOnly = true)
    public List<InvoiceCandidateRow> listCandidates(Integer feeBatchId, String apartmentNumber, String headName) {
        FeeBatch batch = batches.findById(feeBatchId)
                .orElseThrow(() -> new EntityNotFoundException("Fee batch not found with id: " + feeBatchId));
        if (batch.getStatus() == FeeBatchStatus.DRAFT || batch.getStatus() == FeeBatchStatus.DRAFT_CANCELLED) {
            throw new InvalidRequestException("Invoices can only be created for an issued fee batch");
        }
        java.util.Map<Integer, List<FeeCollection>> byHousehold = new java.util.LinkedHashMap<>();
        for (FeeCollection c : collections.findAllByFeeBatchId(feeBatchId)) {
            byHousehold.computeIfAbsent(c.getHousehold().getId(), k -> new java.util.ArrayList<>()).add(c);
        }
        List<Invoice> batchInvoices = invoices.findAll().stream()
                .filter(i -> i.getFeeBatch() != null && i.getFeeBatch().getId().equals(feeBatchId))
                .toList();
        return byHousehold.entrySet().stream()
                .map(entry -> {
                    Integer householdId = entry.getKey();
                    List<FeeCollection> items = entry.getValue();
                    List<FeeCollection> activeItems = items.stream()
                            .filter(c -> !Boolean.TRUE.equals(c.getVoided())).toList();
                    List<Invoice> householdInvoices = batchInvoices.stream()
                            .filter(i -> i.getHousehold().getId().equals(householdId)).toList();
                    Invoice activeInvoice = householdInvoices.stream()
                            .filter(i -> i.getStatus() != InvoiceStatus.CANCELLED)
                            .findFirst().orElse(null);
                    String capability = activeInvoice != null ? "HAS_ACTIVE_INVOICE"
                            : householdInvoices.isEmpty() ? "NO_INVOICE" : "ONLY_CANCELLED";
                    boolean canCreate = activeInvoice == null && !activeItems.isEmpty();
                    long total = activeItems.stream()
                            .mapToLong(c -> Math.round(c.getAmount() == null ? 0 : c.getAmount())).sum();
                    FeeCollection first = items.get(0);
                    return new InvoiceCandidateRow(householdId, first.getSnapshotApartmentNumber(),
                            first.getSnapshotHeadName(), capability, canCreate,
                            activeInvoice == null ? null : activeInvoice.getId(),
                            activeInvoice == null ? null : activeInvoice.getCode(),
                            total, activeItems.size());
                })
                .filter(r -> apartmentNumber == null || apartmentNumber.isBlank()
                        || (r.snapshotApartmentNumber() != null && r.snapshotApartmentNumber()
                                .toLowerCase(java.util.Locale.ROOT)
                                .contains(apartmentNumber.trim().toLowerCase(java.util.Locale.ROOT))))
                .filter(r -> headName == null || headName.isBlank()
                        || com.bluemoon.apartment.common.validation.TextSearch
                                .containsNormalized(r.snapshotHeadName(), headName))
                .sorted(java.util.Comparator.comparing(
                                (InvoiceCandidateRow r) -> r.snapshotApartmentNumber() == null
                                        ? "" : r.snapshotApartmentNumber(), String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(r -> r.snapshotHeadName() == null ? "" : r.snapshotHeadName(),
                                String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    /** Các Khoản thu còn hiệu lực (chưa vô hiệu) của hộ trong đợt gắn với hoá đơn. */
    public List<FeeCollection> activeItems(FeeBatch batch, Household household) {
        return collections.findAllByFeeBatchId(batch.getId()).stream()
                .filter(c -> c.getHousehold().getId().equals(household.getId()))
                .filter(c -> !Boolean.TRUE.equals(c.getVoided()))
                .toList();
    }

    public Invoice load(Integer id) {
        return invoices.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Invoice not found with id: " + id));
    }

    public Invoice save(Invoice invoice) {
        return invoices.save(invoice);
    }

    private String newCode() {
        String code;
        do {
            code = "HD-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        } while (invoices.findByCode(code).isPresent());
        return code;
    }

    private InvoiceResponse toResponse(Invoice invoice) {
        return toResponse(invoice, false);
    }

    private InvoiceResponse toResponse(Invoice invoice, boolean detail) {
        List<FeeCollectionResponse> items = collections.findAllByFeeBatchId(invoice.getFeeBatch().getId()).stream()
                .filter(c -> c.getHousehold().getId().equals(invoice.getHousehold().getId()))
                .map(ResponseMappers::toFeeCollectionResponse)
                .toList();
        List<PaymentResponse> paymentResponses = payments.findAllByInvoiceId(invoice.getId()).stream()
                .map(p -> new PaymentResponse(p.getId(), invoice.getId(), null, p.getMethod(), p.getAmountVnd(),
                        p.getStatus(), p.getGatewayTxCode(),
                        paymentItems.findAllByPaymentId(p.getId()).stream()
                                .map(i -> i.getFeeCollection().getId()).toList(),
                        p.getCancelReason(), p.getRefundTxCode(), p.getRecordedBy(), p.getRecordedAt()))
                .toList();
        double paid = paymentResponses.stream()
                .filter(p -> p.status() == PaymentStatus.EFFECTIVE)
                .mapToLong(PaymentResponse::amountVnd).sum();
        double total = invoice.getTotalAmount() == null ? 0 : invoice.getTotalAmount();
        List<FeeCollectionResponse> unpaidNotInvoiced = detail
                ? unpaidNotInvoicedItems(invoice.getHousehold().getId()) : List.of();
        List<InvoiceResponse.HouseholdDonationView> donationViews = detail
                ? householdDonationViews(invoice.getHousehold().getId()) : List.of();
        List<InvoiceResponse.CancelledDonationPaymentView> cancelledDonations = detail
                ? cancelledDonationPaymentViews(invoice.getHousehold().getId()) : List.of();
        return new InvoiceResponse(invoice.getId(), invoice.getCode(), invoice.getFeeBatch().getId(),
                invoice.getHousehold().getId(), invoice.getHousehold().getHouseholdCode(),
                invoice.getStatus(), invoice.getTotalAmount(), paid, total - paid, items, paymentResponses,
                invoice.getCancelledReason(), invoice.getCancelledBy(), invoice.getCancelledAt(),
                invoice.getCreatedAt(), unpaidNotInvoiced, donationViews, cancelledDonations,
                invoice.getVersion());
    }

    /**
     * UC040 mục Khoản thu chưa lập hoá đơn: Khoản thu chưa vô hiệu chưa thuộc hoá đơn nào ở trạng thái
     * chưa huỷ của hộ (kể cả khoản thuộc hoá đơn đã huỷ; không gồm khoản đã bị vô hiệu do thay thế đợt).
     */
    private List<FeeCollectionResponse> unpaidNotInvoicedItems(Integer householdId) {
        return collections.findAllByHouseholdId(householdId).stream()
                .filter(c -> c.getFeeBatch() != null)
                .filter(c -> !Boolean.TRUE.equals(c.getVoided()))
                .filter(c -> !invoices.existsByFeeBatchIdAndHouseholdIdAndStatusNot(
                        c.getFeeBatch().getId(), householdId, InvoiceStatus.CANCELLED))
                .sorted(java.util.Comparator.comparing(
                                (FeeCollection c) -> c.getFeeBatch().getPeriod(),
                                java.util.Comparator.nullsLast(java.util.Comparator.reverseOrder()))
                        .thenComparing(c -> c.getFeeType() == null ? "" : c.getFeeType().getName(),
                                String.CASE_INSENSITIVE_ORDER))
                .map(ResponseMappers::toFeeCollectionResponse)
                .toList();
    }

    /**
     * UC040 bước 8: toàn bộ Khoản đóng góp của hộ (mọi đợt, sắp thời gian bắt đầu đợt giảm dần rồi
     * thời điểm đăng ký giảm dần) kèm trạng thái giao dịch QR gần nhất của từng khoản.
     */
    private List<InvoiceResponse.HouseholdDonationView> householdDonationViews(Integer householdId) {
        if (donations == null) {
            return List.of();
        }
        return donations.findAllByHouseholdId(householdId).stream()
                .sorted(java.util.Comparator.comparing(
                                (Donation d) -> d.getDonationCampaign() == null ? null
                                        : d.getDonationCampaign().getStartDate(),
                                java.util.Comparator.nullsLast(java.util.Comparator.reverseOrder()))
                        .thenComparing(Donation::getCreatedAt,
                                java.util.Comparator.nullsLast(java.util.Comparator.reverseOrder())))
                .map(d -> {
                    LocalDateTime recordedAt = payments.findAllByDonationId(d.getId()).stream()
                            .filter(p -> p.getStatus() == PaymentStatus.EFFECTIVE)
                            .map(PaymentRecord::getRecordedAt)
                            .filter(java.util.Objects::nonNull)
                            .max(java.time.LocalDateTime::compareTo)
                            .orElse(null);
                    QrTransaction latestQr = qrTransactions.findAllByDonationId(d.getId()).stream()
                            .max(java.util.Comparator.comparing(QrTransaction::getCreatedAt,
                                    java.util.Comparator.nullsLast(java.time.LocalDateTime::compareTo)))
                            .orElse(null);
                    return new InvoiceResponse.HouseholdDonationView(d.getId(),
                            d.getDonationCampaign() == null ? null : d.getDonationCampaign().getId(),
                            d.getDonationCampaign() == null ? null : d.getDonationCampaign().getName(),
                            Math.round(d.getAmount() == null ? 0 : d.getAmount()),
                            d.getRegistrationStatus(), d.getDonationDate(), recordedAt,
                            latestQr == null ? null : latestQr.getStatus(),
                            latestQr == null ? null : latestQr.getGatewayTxCode(),
                            latestQr == null ? null : latestQr.getAmountVnd(),
                            latestQr == null ? null : latestQr.getCreatedAt(),
                            latestQr == null ? null : latestQr.getExpiresAt());
                })
                .toList();
    }

    /** UC040 bước 8: lịch sử ghi nhận đóng góp đã huỷ của hộ — chỉ Ban quản trị xem được. */
    private List<InvoiceResponse.CancelledDonationPaymentView> cancelledDonationPaymentViews(Integer householdId) {
        if (donations == null || !accountScope.isAdmin()) {
            return List.of();
        }
        List<Donation> householdDonations = donations.findAllByHouseholdId(householdId);
        java.util.Map<Integer, Donation> byId = new java.util.HashMap<>();
        for (Donation d : householdDonations) {
            byId.put(d.getId(), d);
        }
        return householdDonations.stream()
                .flatMap(d -> payments.findAllByDonationId(d.getId()).stream()
                        .filter(p -> p.getStatus() == PaymentStatus.CANCELLED)
                        .map(p -> new InvoiceResponse.CancelledDonationPaymentView(p.getId(), d.getId(),
                                d.getDonationCampaign() == null ? null : d.getDonationCampaign().getName(),
                                p.getAmountVnd() == null ? 0 : p.getAmountVnd(),
                                p.getCancelReason(), p.getCancelledBy(), p.getCancelledAt(),
                                p.getRecordedBy(), p.getRecordedAt())))
                .sorted(java.util.Comparator.comparing(
                        InvoiceResponse.CancelledDonationPaymentView::recordedAt,
                        java.util.Comparator.nullsLast(java.util.Comparator.reverseOrder())))
                .toList();
    }
}
