package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.response.HouseholdPaymentStatus;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.Invoice;
import com.bluemoon.apartment.domain.entity.PaymentItem;
import com.bluemoon.apartment.domain.entity.PaymentRecord;
import com.bluemoon.apartment.domain.entity.QrTransaction;
import com.bluemoon.apartment.domain.repository.FeeBatchRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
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
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * UC045 — Tra cứu tình trạng nộp của hộ trong đợt thu (Ban quản trị, thuần đọc): bảng tình
 * trạng nộp theo hộ trong một Đợt thu đã phát hành và chi tiết từng Khoản thu của hộ chọn,
 * gồm ghi nhận nộp hiệu lực gần nhất, lịch sử ghi nhận đã huỷ và giao dịch QR chưa chốt.
 * Tổng/tình trạng cấp hộ suy từ ghi nhận còn hiệu lực, loại Khoản thu đã bị vô hiệu do thay
 * thế đợt (BR-NV04-02); không hiển thị căn cứ tính (UC035) và không có tổng toàn đợt (UC057/058).
 */
@Service
@Transactional(readOnly = true)
public class HouseholdPaymentStatusService {
    private static final DateTimeFormatter VIEWED_AT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    /** Giao dịch QR chưa chốt kết quả (luồng 6a): chờ/thất bại/hết hạn/cần xử lý/cần hoàn tiền. */
    private static final Set<QrTransactionStatus> UNFINISHED_QR = Set.of(
            QrTransactionStatus.PENDING, QrTransactionStatus.FAILED, QrTransactionStatus.EXPIRED,
            QrTransactionStatus.NEEDS_PROCESSING, QrTransactionStatus.NEEDS_REFUND);

    private final FeeBatchRepository batches;
    private final FeeCollectionRepository collections;
    private final InvoiceRepository invoices;
    private final PaymentItemRepository paymentItems;
    private final PaymentRecordRepository payments;
    private final QrTransactionRepository qrTransactions;

    public HouseholdPaymentStatusService(FeeBatchRepository batches, FeeCollectionRepository collections,
                                         InvoiceRepository invoices, PaymentItemRepository paymentItems,
                                         PaymentRecordRepository payments, QrTransactionRepository qrTransactions) {
        this.batches = batches;
        this.collections = collections;
        this.invoices = invoices;
        this.paymentItems = paymentItems;
        this.payments = payments;
        this.qrTransactions = qrTransactions;
    }

    /**
     * Danh sách hộ có Khoản thu chưa vô hiệu trong đợt, lọc tùy chọn theo số căn/chủ hộ
     * snapshot tại phát hành và tình trạng tổng hợp của hộ; sắp theo số căn tăng dần.
     */
    public HouseholdPaymentStatus.View list(Integer batchId, String keyword, String statusFilter) {
        FeeBatch batch = requireIssuedBatch(batchId);
        Map<Integer, List<Invoice>> invoicesByHousehold = invoicesByHousehold(batchId);
        String needle = keyword == null ? "" : keyword.trim().toLowerCase(Locale.ROOT);
        List<HouseholdPaymentStatus.HouseholdRow> rows = activeByHousehold(batchId).values().stream()
                .map(items -> toRow(items, invoicesByHousehold.getOrDefault(
                        items.get(0).getHousehold().getId(), List.of())))
                .filter(r -> needle.isBlank()
                        || contains(r.apartmentNumber(), needle) || contains(r.headName(), needle))
                .filter(r -> statusFilter == null || statusFilter.isBlank()
                        || r.status().equalsIgnoreCase(statusFilter.trim()))
                .sorted(Comparator.comparing(HouseholdPaymentStatus.HouseholdRow::apartmentNumber,
                                Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(HouseholdPaymentStatus.HouseholdRow::householdId))
                .toList();
        return new HouseholdPaymentStatus.View(now(), batch.getId(), batch.getName(), rows);
    }

    /**
     * Chi tiết một hộ trong đợt: từng Khoản thu (kèm nhãn "đã bị thay thế" cho khoản vô hiệu,
     * ghi nhận hiệu lực gần nhất nếu đã nộp, giao dịch QR chưa chốt nếu có) và lịch sử ghi
     * nhận đã huỷ của các Khoản thu trong đợt.
     */
    public HouseholdPaymentStatus.Detail detail(Integer batchId, Integer householdId) {
        FeeBatch batch = requireIssuedBatch(batchId);
        List<FeeCollection> all = collections.findAllByFeeBatchId(batchId).stream()
                .filter(c -> c.getHousehold().getId().equals(householdId))
                .toList();
        if (all.isEmpty()) {
            throw new EntityNotFoundException("Household has no fee collections in this fee batch");
        }
        List<FeeCollection> active = all.stream()
                .filter(c -> !Boolean.TRUE.equals(c.getVoided())).toList();
        FeeCollection first = active.isEmpty() ? all.get(0) : active.get(0);
        String apartmentNumber = snapshotApartment(first);
        String headName = snapshotHead(first);
        List<Invoice> householdInvoices = invoicesByHousehold(batchId)
                .getOrDefault(householdId, List.of());
        List<HouseholdPaymentStatus.UnfinishedQr> unfinishedQr = unfinishedQrFor(householdInvoices);

        List<HouseholdPaymentStatus.Item> items = all.stream()
                .sorted(Comparator.comparing((FeeCollection c) -> c.getFeeType().getName())
                        .thenComparing(FeeCollection::getId))
                .map(c -> toItem(c, batch, unfinishedQr))
                .toList();
        List<HouseholdPaymentStatus.CancelledPayment> cancelled = cancelledPayments(all);

        return new HouseholdPaymentStatus.Detail(batch.getId(), batch.getName(), householdId,
                apartmentNumber, headName, required(active), paidAmount(active),
                required(active) - paidAmount(active), aggregateStatus(active),
                invoiceStatusLabel(householdInvoices, active), items, unfinishedQr, cancelled);
    }

    // ---------- helpers ----------

    private FeeBatch requireIssuedBatch(Integer batchId) {
        FeeBatch batch = batches.findById(batchId)
                .orElseThrow(() -> new EntityNotFoundException("Fee batch not found with id: " + batchId));
        if (batch.getStatus() == FeeBatchStatus.DRAFT || batch.getStatus() == FeeBatchStatus.DRAFT_CANCELLED) {
            throw new InvalidRequestException("Fee batch has not been issued");
        }
        return batch;
    }

    private Map<Integer, List<FeeCollection>> activeByHousehold(Integer batchId) {
        Map<Integer, List<FeeCollection>> byHousehold = new LinkedHashMap<>();
        for (FeeCollection c : collections.findAllByFeeBatchId(batchId)) {
            if (!Boolean.TRUE.equals(c.getVoided())) {
                byHousehold.computeIfAbsent(c.getHousehold().getId(), k -> new ArrayList<>()).add(c);
            }
        }
        return byHousehold;
    }

    private Map<Integer, List<Invoice>> invoicesByHousehold(Integer batchId) {
        Map<Integer, List<Invoice>> byHousehold = new LinkedHashMap<>();
        for (Invoice invoice : invoices.findAllByFeeBatchId(batchId)) {
            byHousehold.computeIfAbsent(invoice.getHousehold().getId(), k -> new ArrayList<>()).add(invoice);
        }
        return byHousehold;
    }

    private HouseholdPaymentStatus.HouseholdRow toRow(List<FeeCollection> active,
                                                      List<Invoice> householdInvoices) {
        FeeCollection first = active.get(0);
        return new HouseholdPaymentStatus.HouseholdRow(first.getHousehold().getId(),
                snapshotApartment(first), snapshotHead(first), required(active), paidAmount(active),
                required(active) - paidAmount(active), aggregateStatus(active),
                invoiceStatusLabel(householdInvoices, active));
    }

    private HouseholdPaymentStatus.Item toItem(FeeCollection c, FeeBatch batch,
                                               List<HouseholdPaymentStatus.UnfinishedQr> unfinishedQr) {
        long amount = Math.round(c.getAmount());
        if (Boolean.TRUE.equals(c.getVoided())) {
            // Khoản bị vô hiệu do thay thế đợt: nhãn riêng thay cho chưa nộp, không còn ghi nhận/QR.
            return new HouseholdPaymentStatus.Item(c.getId(), c.getFeeType().getId(),
                    c.getFeeType().getName(), amount,
                    c.getDueDate() != null ? c.getDueDate() : batch.getDueDate(),
                    "REPLACED", null, List.of());
        }
        boolean paid = Boolean.TRUE.equals(c.getIsPaid());
        return new HouseholdPaymentStatus.Item(c.getId(), c.getFeeType().getId(),
                c.getFeeType().getName(), amount,
                c.getDueDate() != null ? c.getDueDate() : batch.getDueDate(),
                paid ? "PAID" : "UNPAID", paid ? latestEffectivePayment(c) : null, unfinishedQr);
    }

    /** Ghi nhận nộp còn hiệu lực gần nhất bao phủ Khoản thu (theo thời điểm ghi nhận, lớn id thắng khi hòa). */
    private HouseholdPaymentStatus.LatestPayment latestEffectivePayment(FeeCollection c) {
        return paymentItems.findAllByFeeCollectionId(c.getId()).stream()
                .map(PaymentItem::getPayment)
                .filter(p -> p.getStatus() == PaymentStatus.EFFECTIVE)
                .max(Comparator.comparing(PaymentRecord::getRecordedAt,
                                Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(PaymentRecord::getId,
                                Comparator.nullsLast(Comparator.naturalOrder())))
                .map(p -> new HouseholdPaymentStatus.LatestPayment(p.getId(),
                        p.getMethod() == null ? null : p.getMethod().name(), p.getRecordedAt(),
                        p.getRecordedBy(), p.getGatewayTxCode()))
                .orElse(null);
    }

    /** Lịch sử ghi nhận đã huỷ của Khoản thu trong đợt: ghi nhận đã huỷ, lý do huỷ, người/thời điểm huỷ. */
    private List<HouseholdPaymentStatus.CancelledPayment> cancelledPayments(List<FeeCollection> items) {
        return items.stream()
                .flatMap(c -> paymentItems.findAllByFeeCollectionId(c.getId()).stream()
                        .filter(i -> i.getPayment().getStatus() == PaymentStatus.CANCELLED)
                        .map(i -> new HouseholdPaymentStatus.CancelledPayment(
                                i.getPayment().getId(), c.getId(), c.getFeeType().getName(),
                                i.getPayment().getMethod() == null ? null : i.getPayment().getMethod().name(),
                                i.getPayment().getRecordedAt(), i.getPayment().getCancelReason(),
                                i.getPayment().getCancelledBy(), i.getPayment().getCancelledAt(),
                                i.getPayment().getAmountVnd() == null ? 0L : i.getPayment().getAmountVnd().longValue())))
                .sorted(Comparator.comparing(HouseholdPaymentStatus.CancelledPayment::cancelledAt,
                                Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(HouseholdPaymentStatus.CancelledPayment::paymentId,
                                Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    /** Giao dịch QR chưa chốt của mọi hoá đơn của hộ trong đợt (kể cả khoản đã nộp bằng kênh khác còn QR chưa chốt). */
    private List<HouseholdPaymentStatus.UnfinishedQr> unfinishedQrFor(List<Invoice> householdInvoices) {
        return householdInvoices.stream()
                .flatMap(invoice -> qrTransactions
                        .findAllByInvoiceIdAndStatusIn(invoice.getId(), UNFINISHED_QR).stream())
                .map(q -> new HouseholdPaymentStatus.UnfinishedQr(q.getId(), q.getGatewayTxCode(),
                        q.getCreatedAt(), q.getExpiresAt(),
                        q.getAmountVnd() == null ? 0 : q.getAmountVnd(),
                        q.getStatus() == null ? null : q.getStatus().name()))
                .sorted(Comparator.comparing(HouseholdPaymentStatus.UnfinishedQr::createdAt,
                                Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(HouseholdPaymentStatus.UnfinishedQr::qrTransactionId,
                                Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    /**
     * Cột trạng thái hoá đơn theo quy tắc ưu tiên Mục 1.3: hoá đơn chưa huỷ hiện hành (duy nhất)
     * quyết định nhãn, suy từ các Khoản thu hiệu lực (loại khoản bị vô hiệu đóng băng); chỉ khi
     * không còn hoá đơn chưa huỷ mới hiện "đã huỷ"; chưa lập hoá đơn nào hiện "chưa lập hoá đơn".
     */
    private String invoiceStatusLabel(List<Invoice> householdInvoices, List<FeeCollection> active) {
        if (householdInvoices.isEmpty()) {
            return "NOT_CREATED";
        }
        Invoice current = householdInvoices.stream()
                .filter(i -> i.getStatus() != InvoiceStatus.CANCELLED)
                .max(Comparator.comparing(Invoice::getCreatedAt,
                        Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(Invoice::getId, Comparator.nullsLast(Comparator.naturalOrder())))
                .orElse(null);
        if (current == null) {
            return "CANCELLED";
        }
        if (active.isEmpty()) {
            return current.getStatus() == null ? "UNPAID" : current.getStatus().name();
        }
        long paidCount = active.stream().filter(c -> Boolean.TRUE.equals(c.getIsPaid())).count();
        if (paidCount == 0) {
            return "UNPAID";
        }
        return paidCount == active.size() ? "PAID" : "PARTIALLY_PAID";
    }

    private long required(List<FeeCollection> items) {
        return items.stream().mapToLong(c -> Math.round(c.getAmount())).sum();
    }

    private long paidAmount(List<FeeCollection> items) {
        return items.stream().filter(c -> Boolean.TRUE.equals(c.getIsPaid()))
                .mapToLong(c -> Math.round(c.getAmount())).sum();
    }

    /** Tình trạng tổng hợp cấp hộ theo BR-NV04-02: chưa nộp gì/đã nộp một phần/đã nộp hết. */
    private String aggregateStatus(List<FeeCollection> active) {
        long paidCount = active.stream().filter(c -> Boolean.TRUE.equals(c.getIsPaid())).count();
        if (paidCount == 0) {
            return "NOT_PAID";
        }
        return paidCount == active.size() ? "PAID" : "PARTIALLY_PAID";
    }

    private String snapshotApartment(FeeCollection c) {
        return c.getSnapshotApartmentNumber() != null
                ? c.getSnapshotApartmentNumber() : c.getHousehold().getApartmentNumber();
    }

    private String snapshotHead(FeeCollection c) {
        return c.getSnapshotHeadName() != null
                ? c.getSnapshotHeadName() : c.getHousehold().getOwnerName();
    }

    private boolean contains(String value, String needle) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(needle);
    }

    private String now() {
        return LocalDateTime.now().format(VIEWED_AT);
    }
}
