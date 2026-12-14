package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.CancelPaymentRequest;
import com.bluemoon.apartment.api.response.PaymentResponse;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.Invoice;
import com.bluemoon.apartment.domain.entity.PaymentItem;
import com.bluemoon.apartment.domain.entity.PaymentRecord;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.InvoiceRepository;
import com.bluemoon.apartment.domain.repository.PaymentItemRepository;
import com.bluemoon.apartment.domain.repository.PaymentRecordRepository;
import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
import com.bluemoon.apartment.domain.vocabulary.InvoiceStatus;
import com.bluemoon.apartment.domain.vocabulary.PaymentMethod;
import com.bluemoon.apartment.domain.vocabulary.PaymentStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

/**
 * Ghi nhận nộp (SRS NV04/UC041-042): tiền mặt ghi đúng các Khoản thu đã chọn trong hoá đơn,
 * không nộp thiếu/thừa từng khoản và không lưu tiền thực nhận khác tổng; hủy ghi nhận giữ vết,
 * với QR bắt buộc xác nhận đã hoàn tiền ngoài hệ thống kèm mã giao dịch.
 */
@Service
@Transactional
public class PaymentService {
    private final InvoiceRepository invoices;
    private final PaymentRecordRepository payments;
    private final PaymentItemRepository paymentItems;
    private final FeeCollectionRepository collections;
    private final HistoryRecordService history;

    public PaymentService(InvoiceRepository invoices, PaymentRecordRepository payments,
                          PaymentItemRepository paymentItems, FeeCollectionRepository collections) {
        this(invoices, payments, paymentItems, collections, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public PaymentService(InvoiceRepository invoices, PaymentRecordRepository payments,
                          PaymentItemRepository paymentItems, FeeCollectionRepository collections,
                          HistoryRecordService history) {
        this.invoices = invoices;
        this.payments = payments;
        this.paymentItems = paymentItems;
        this.collections = collections;
        this.history = history;
    }

    /** C1: ghi vết ghi nhận nộp (UC041/UC042); bỏ qua khi bản ghi chưa được gán định danh (mock). */
    private void record(PaymentRecord payment, String actionType, String details) {
        if (history != null && payment != null && payment.getId() != null) {
            history.recordAction("PaymentRecord", payment.getId(), actionType, details);
        }
    }

    /** UC041: nộp trực tiếp (tiền mặt) một hoặc nhiều Khoản thu của đúng hoá đơn đó. */
    public PaymentResponse recordCash(Integer invoiceId, List<Integer> feeCollectionIds) {
        Invoice invoice = invoices.findById(invoiceId)
                .orElseThrow(() -> new EntityNotFoundException("Invoice not found with id: " + invoiceId));
        PaymentRecord payment = applyToInvoice(invoice, feeCollectionIds, PaymentMethod.CASH, null);
        return toResponse(payment);
    }

    /**
     * Áp một khoản nộp hiệu lực lên các Khoản thu đã chọn, dùng chung cho tiền mặt và QR.
     * Tổng luôn là tổng đúng của các khoản được chọn tại thời điểm áp — không nhận số tiền từ client.
     */
    public PaymentRecord applyToInvoice(Invoice invoice, List<Integer> feeCollectionIds,
                                        PaymentMethod method, String gatewayTxCode) {
        if (invoice.getStatus() == InvoiceStatus.CANCELLED) {
            throw new InvalidRequestException("Invoice has been cancelled");
        }
        if (feeCollectionIds == null || feeCollectionIds.isEmpty()) {
            throw new InvalidRequestException("At least one fee collection must be selected");
        }
        if (Set.copyOf(feeCollectionIds).size() != feeCollectionIds.size()) {
            throw new InvalidRequestException("Duplicate fee collections in payment");
        }
        List<FeeCollection> items = feeCollectionIds.stream()
                .map(id -> collections.findById(id)
                        .orElseThrow(() -> new EntityNotFoundException("Fee collection not found with id: " + id)))
                .toList();
        for (FeeCollection item : items) {
            if (item.getFeeBatch() == null || !item.getFeeBatch().getId().equals(invoice.getFeeBatch().getId())
                    || !item.getHousehold().getId().equals(invoice.getHousehold().getId())) {
                throw new InvalidRequestException("Fee collection does not belong to this invoice");
            }
            if (Boolean.TRUE.equals(item.getVoided())) {
                throw new InvalidRequestException("Fee collection has been voided");
            }
            if (Boolean.TRUE.equals(item.getIsPaid())) {
                throw new InvalidRequestException("Fee collection is already paid");
            }
        }
        long totalVnd = items.stream().mapToLong(i -> Math.round(i.getAmount())).sum();
        String actor = CurrentUser.currentUsername();
        // C2 (UC041): nhận quyền từng khoản bằng UPDATE nguyên tử TRƯỚC khi ghi PaymentRecord —
        // khoản đã bị giao dịch khác nhận (isPaid đã chuyển) thì cả thao tác dừng, không sinh bản ghi nộp.
        for (FeeCollection item : items) {
            int claimed = collections.markPaidIfUnpaid(item.getId(), LocalDate.now(), actor, actor);
            if (claimed == 0) {
                throw new com.bluemoon.apartment.common.error.OptimisticLockConflictException(
                        "Fee collection " + item.getId() + " was already paid by another operation");
            }
        }
        PaymentRecord payment = payments.save(PaymentRecord.builder()
                .invoice(invoice)
                .method(method)
                .amountVnd(totalVnd)
                .status(PaymentStatus.EFFECTIVE)
                .gatewayTxCode(gatewayTxCode)
                .recordedBy(actor)
                .build());
        for (FeeCollection item : items) {
            paymentItems.save(PaymentItem.builder().payment(payment).feeCollection(item)
                    .amountVnd(Math.round(item.getAmount())).build());
            item.setIsPaid(true);
            item.setPaidDate(LocalDate.now());
            item.setCollectedBy(actor);
            collections.save(item);
        }
        recomputeInvoiceStatus(invoice);
        record(payment, "RECORD_PAYMENT", "method: -> " + method + "; amountVnd: -> " + totalVnd
                + "; invoiceId: -> " + invoice.getId() + "; items: -> " + feeCollectionIds
                + (gatewayTxCode == null ? "" : "; gatewayTxCode: -> " + gatewayTxCode));
        return payment;
    }

    /** Áp khoản nộp QR cho đúng một khoản đóng góp đã đăng ký (UC042/UC044). */
    public PaymentRecord applyToDonation(Donation donation, String gatewayTxCode) {
        if (donation.getRegistrationStatus() != DonationRegistrationStatus.REGISTERED) {
            throw new InvalidRequestException("Only a registered donation can be paid");
        }
        long amountVnd = Math.round(donation.getAmount());
        PaymentRecord payment = payments.save(PaymentRecord.builder()
                .donation(donation)
                .method(PaymentMethod.QR)
                .amountVnd(amountVnd)
                .status(PaymentStatus.EFFECTIVE)
                .gatewayTxCode(gatewayTxCode)
                .recordedBy(CurrentUser.currentUsername())
                .build());
        donation.setRegistrationStatus(DonationRegistrationStatus.PAID);
        donation.setDonationDate(LocalDate.now());
        record(payment, "RECORD_PAYMENT", "method: -> QR; amountVnd: -> " + amountVnd
                + "; donationId: -> " + donation.getId()
                + (gatewayTxCode == null ? "" : "; gatewayTxCode: -> " + gatewayTxCode));
        return payment;
    }

    /** Hủy ghi nhận nộp: giữ bản ghi đã hủy kèm lý do/người/thời điểm; khoản thu mở lại chưa nộp. */
    public PaymentResponse cancelPayment(Integer paymentId, CancelPaymentRequest request) {
        // UC041: lý do huỷ ghi nhận giới hạn 500 ký tự (kiểm ở service, không chỉ ở request).
        if (request.reason() == null || request.reason().isBlank()) {
            throw new InvalidRequestException("Cancel reason cannot be empty");
        }
        if (request.reason().trim().length() > 500) {
            throw new InvalidRequestException("Cancel reason must not exceed 500 characters");
        }
        PaymentRecord payment = payments.findById(paymentId)
                .orElseThrow(() -> new EntityNotFoundException("Payment not found with id: " + paymentId));
        if (payment.getStatus() == PaymentStatus.CANCELLED) {
            throw new InvalidRequestException("Payment has already been cancelled");
        }
        if (payment.getMethod() == PaymentMethod.QR) {
            if (!Boolean.TRUE.equals(request.refundConfirmed())
                    || request.refundTxCode() == null || request.refundTxCode().isBlank()) {
                throw new InvalidRequestException(
                        "QR payment cancellation requires external refund confirmation and transaction code");
            }
            payment.setRefundTxCode(request.refundTxCode().trim());
        }
        payment.setStatus(PaymentStatus.CANCELLED);
        payment.setCancelReason(request.reason().trim());
        payment.setCancelledBy(CurrentUser.currentUsername());
        payment.setCancelledAt(LocalDateTime.now());
        payments.save(payment);

        for (PaymentItem item : paymentItems.findAllByPaymentId(paymentId)) {
            FeeCollection collection = item.getFeeCollection();
            collection.setIsPaid(false);
            collection.setPaidDate(null);
            collection.setPaidBy(null);
            collection.setCollectedBy(null);
            collections.save(collection);
        }
        if (payment.getDonation() != null) {
            payment.getDonation().setRegistrationStatus(DonationRegistrationStatus.REGISTERED);
            payment.getDonation().setDonationDate(null);
        }
        if (payment.getInvoice() != null) {
            recomputeInvoiceStatus(payment.getInvoice());
        }
        record(payment, "CANCEL_PAYMENT", "status: EFFECTIVE -> CANCELLED; reason: " + payment.getCancelReason()
                + (payment.getRefundTxCode() == null ? "" : "; refundTxCode: -> " + payment.getRefundTxCode()));
        return toResponse(payment);
    }

    public void recomputeInvoiceStatus(Invoice invoice) {
        if (invoice.getStatus() == InvoiceStatus.CANCELLED) {
            return;
        }
        List<FeeCollection> items = collections.findAllByFeeBatchId(invoice.getFeeBatch().getId()).stream()
                .filter(c -> c.getHousehold().getId().equals(invoice.getHousehold().getId()))
                .filter(c -> !Boolean.TRUE.equals(c.getVoided()))
                .toList();
        long unpaid = items.stream().filter(c -> !Boolean.TRUE.equals(c.getIsPaid())).count();
        InvoiceStatus newStatus = unpaid == 0 ? InvoiceStatus.PAID
                : items.stream().anyMatch(c -> Boolean.TRUE.equals(c.getIsPaid()))
                        ? InvoiceStatus.PARTIALLY_PAID : InvoiceStatus.UNPAID;
        invoice.setStatus(newStatus);
        invoices.save(invoice);
    }

    public PaymentResponse toResponse(PaymentRecord payment) {
        return new PaymentResponse(payment.getId(),
                payment.getInvoice() == null ? null : payment.getInvoice().getId(),
                payment.getDonation() == null ? null : payment.getDonation().getId(),
                payment.getMethod(), payment.getAmountVnd(), payment.getStatus(), payment.getGatewayTxCode(),
                paymentItems.findAllByPaymentId(payment.getId()).stream()
                        .map(i -> i.getFeeCollection().getId()).toList(),
                payment.getCancelReason(), payment.getRefundTxCode(), payment.getRecordedBy(),
                payment.getRecordedAt());
    }
}
