package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.CancelInvoiceRequest;
import com.bluemoon.apartment.api.request.CreateInvoiceRequest;
import com.bluemoon.apartment.api.response.FeeCollectionResponse;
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

    public InvoiceService(InvoiceRepository invoices, FeeBatchRepository batches,
                          HouseholdRepository households, FeeCollectionRepository collections,
                          PaymentRecordRepository payments, PaymentItemRepository paymentItems,
                          QrTransactionRepository qrTransactions, AccountScope accountScope) {
        this.invoices = invoices;
        this.batches = batches;
        this.households = households;
        this.collections = collections;
        this.payments = payments;
        this.paymentItems = paymentItems;
        this.qrTransactions = qrTransactions;
        this.accountScope = accountScope;
    }

    public InvoiceResponse create(CreateInvoiceRequest request) {
        FeeBatch batch = batches.findById(request.feeBatchId())
                .orElseThrow(() -> new EntityNotFoundException("Fee batch not found with id: " + request.feeBatchId()));
        Household household = households.findById(request.householdId())
                .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + request.householdId()));
        if (batch.getStatus() == FeeBatchStatus.DRAFT || batch.getStatus() == FeeBatchStatus.DRAFT_CANCELLED) {
            throw new InvalidRequestException("Invoices can only be created for an issued fee batch");
        }
        if (invoices.existsByFeeBatchIdAndHouseholdIdAndStatusNot(
                batch.getId(), household.getId(), InvoiceStatus.CANCELLED)) {
            throw new InvalidRequestException("Household already has an active invoice in this fee batch");
        }
        List<FeeCollection> items = activeItems(batch, household);
        if (items.isEmpty()) {
            throw new InvalidRequestException("Household has no fee items in this fee batch");
        }
        double total = items.stream().mapToDouble(FeeCollection::getAmount).sum();
        Invoice saved = invoices.save(Invoice.builder()
                .code(newCode())
                .feeBatch(batch)
                .household(household)
                .status(InvoiceStatus.UNPAID)
                .totalAmount(total)
                .createdBy(CurrentUser.currentUsername())
                .build());
        return toResponse(saved);
    }

    public InvoiceResponse cancel(Integer id, CancelInvoiceRequest request) {
        Invoice invoice = load(id);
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
        return toResponse(invoices.save(invoice));
    }

    @Transactional(readOnly = true)
    public InvoiceResponse getById(Integer id) {
        Invoice invoice = load(id);
        accountScope.requireHouseholdAccess(invoice.getHousehold().getId());
        return toResponse(invoice);
    }

    @Transactional(readOnly = true)
    public List<InvoiceResponse> listByHousehold(Integer householdId) {
        accountScope.requireHouseholdAccess(householdId);
        if (!households.existsById(householdId)) {
            throw new EntityNotFoundException("Household not found with id: " + householdId);
        }
        return invoices.findAllByHouseholdId(householdId).stream().map(this::toResponse).toList();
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
        return invoices.findAll().stream()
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
        return new InvoiceResponse(invoice.getId(), invoice.getCode(), invoice.getFeeBatch().getId(),
                invoice.getHousehold().getId(), invoice.getHousehold().getHouseholdCode(),
                invoice.getStatus(), invoice.getTotalAmount(), paid, total - paid, items, paymentResponses,
                invoice.getCancelledReason(), invoice.getCancelledBy(), invoice.getCancelledAt(),
                invoice.getCreatedAt());
    }
}
