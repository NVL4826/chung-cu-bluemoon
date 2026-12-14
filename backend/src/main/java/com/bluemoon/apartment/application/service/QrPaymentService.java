package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.QrConfirmRequest;
import com.bluemoon.apartment.api.request.QrRefundRequest;
import com.bluemoon.apartment.api.response.QrTransactionResponse;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.Invoice;
import com.bluemoon.apartment.domain.entity.PaymentRecord;
import com.bluemoon.apartment.domain.entity.QrTransaction;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.InvoiceRepository;
import com.bluemoon.apartment.domain.repository.QrTransactionRepository;
import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;
import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
import com.bluemoon.apartment.domain.vocabulary.InvoiceStatus;
import com.bluemoon.apartment.domain.vocabulary.PaymentMethod;
import com.bluemoon.apartment.domain.vocabulary.QrTransactionStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

/**
 * Thanh toán QR (SRS NV04/UC042): QR hạn 10 phút, tối đa một giao dịch chưa kết thúc cho mỗi
 * hoá đơn/khoản đóng góp. Bảng quyết định khi callback về theo ba biến
 * (gatewaySuccess, paidAt tại cổng so với hạn QR, thời điểm callback xử lý so với hạn QR):
 *   - thành công + trả trước hạn + callback trong hạn  -> áp ghi nhận nộp (APPLIED)
 *   - thành công + trả trước hạn + callback muộn       -> NEEDS_PROCESSING (BQT xử lý tay)
 *   - thành công + trả sau hạn                         -> NEEDS_REFUND (tiền về muộn phải hoàn)
 *   - thất bại trong hạn                               -> FAILED
 * Callback không về mà quá hạn                          -> EXPIRED (qua expire)
 * Bằng chứng hoàn tiền tối thiểu: xác nhận đã hoàn ngoài hệ thống kèm mã giao dịch hoàn.
 */
@Service
@Transactional
public class QrPaymentService {
    private final QrTransactionRepository qrTransactions;
    private final InvoiceRepository invoices;
    private final FeeCollectionRepository collections;
    private final DonationRepository donations;
    private final PaymentService payments;
    private final AccountScope accountScope;
    private final HistoryRecordService history;

    /** C3 (UC042): token kênh callback cổng (cấu hình qr.callback-token); trống = kênh gateway chưa bật. */
    @org.springframework.beans.factory.annotation.Value("${qr.callback-token:}")
    private String callbackToken;

    public QrPaymentService(QrTransactionRepository qrTransactions, InvoiceRepository invoices,
                            FeeCollectionRepository collections, DonationRepository donations,
                            PaymentService payments, AccountScope accountScope) {
        this(qrTransactions, invoices, collections, donations, payments, accountScope, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public QrPaymentService(QrTransactionRepository qrTransactions, InvoiceRepository invoices,
                            FeeCollectionRepository collections, DonationRepository donations,
                            PaymentService payments, AccountScope accountScope,
                            HistoryRecordService history) {
        this.qrTransactions = qrTransactions;
        this.invoices = invoices;
        this.collections = collections;
        this.donations = donations;
        this.payments = payments;
        this.accountScope = accountScope;
        this.history = history;
    }

    /** C1: ghi vết giao dịch QR (UC042) gồm trạng thái kết quả sau mỗi bước xử lý. */
    private void record(QrTransaction qr, String actionType, String details) {
        if (history != null && qr != null && qr.getId() != null) {
            history.recordAction("QrTransaction", qr.getId(), actionType, details);
        }
    }

    private QrTransactionResponse saveAndRespond(QrTransaction qr, String actionType, String details) {
        QrTransaction saved = qrTransactions.save(qr);
        record(saved, actionType, details);
        return toResponse(saved);
    }

    public QrTransactionResponse createForInvoice(Integer invoiceId) {
        return createForInvoice(invoiceId, null);
    }

    /**
     * C3 (UC042): tạo QR cho một hoặc nhiều Khoản thu đã chọn của hoá đơn; danh sách trống/null giữ
     * hành vi cũ (toàn bộ khoản chưa nộp). Mã giao dịch cổng được lưu ngay khi tạo.
     */
    public QrTransactionResponse createForInvoice(Integer invoiceId, List<Integer> feeCollectionIds) {
        // UC042: cư dân của hộ tự tạo QR; Ban quản trị không thanh toán thay hộ.
        if (accountScope.isAdmin()) {
            throw new InvalidRequestException("Only the household resident can create a QR payment");
        }
        Invoice invoice = invoices.findById(invoiceId)
                .orElseThrow(() -> new EntityNotFoundException("Invoice not found with id: " + invoiceId));
        accountScope.requireHouseholdAccess(invoice.getHousehold().getId());
        if (invoice.getStatus() == InvoiceStatus.CANCELLED) {
            throw new InvalidRequestException("Invoice has been cancelled");
        }
        requireNoOpenQrForInvoice(invoiceId);
        List<FeeCollection> unpaid = collections.findAllByFeeBatchId(invoice.getFeeBatch().getId()).stream()
                .filter(c -> c.getHousehold().getId().equals(invoice.getHousehold().getId()))
                .filter(c -> !Boolean.TRUE.equals(c.getVoided()) && !Boolean.TRUE.equals(c.getIsPaid()))
                .toList();
        if (unpaid.isEmpty()) {
            throw new InvalidRequestException("Invoice has no unpaid fee items");
        }
        List<FeeCollection> selected = unpaid;
        if (feeCollectionIds != null && !feeCollectionIds.isEmpty()) {
            if (Set.copyOf(feeCollectionIds).size() != feeCollectionIds.size()) {
                throw new InvalidRequestException("Duplicate fee collections in QR payment");
            }
            selected = unpaid.stream().filter(c -> feeCollectionIds.contains(c.getId())).toList();
            if (selected.size() != feeCollectionIds.size()) {
                throw new InvalidRequestException(
                        "Selected fee collections must be unpaid items of this invoice");
            }
        }
        long amountVnd = selected.stream().mapToLong(c -> Math.round(c.getAmount())).sum();
        List<Integer> selectedIds = selected.stream().map(FeeCollection::getId).toList();
        QrTransaction saved = qrTransactions.save(QrTransaction.builder()
                .invoice(invoice)
                .amountVnd(amountVnd)
                .status(QrTransactionStatus.PENDING)
                .gatewayTxCode(newGatewayTxCode())
                .feeCollectionIds(new java.util.ArrayList<>(selectedIds))
                .expiresAt(LocalDateTime.now().plusMinutes(10))
                .build());
        record(saved, "CREATE_QR", "invoiceId: -> " + invoiceId + "; amountVnd: -> " + amountVnd
                + "; items: -> " + selectedIds + "; status: -> PENDING");
        return toResponse(saved);
    }

    /** Mã giao dịch cổng lưu ngay khi tạo (callback về sau đối chiếu/khớp mã này). */
    private String newGatewayTxCode() {
        return "QR-" + java.util.UUID.randomUUID().toString().substring(0, 12).toUpperCase(java.util.Locale.ROOT);
    }

    public QrTransactionResponse createForDonation(Integer donationId) {
        if (accountScope.isAdmin()) {
            throw new InvalidRequestException("Only the household resident can create a QR payment");
        }
        Donation donation = donations.findById(donationId)
                .orElseThrow(() -> new EntityNotFoundException("Donation not found with id: " + donationId));
        accountScope.requireHouseholdAccess(donation.getHousehold().getId());
        if (donation.getRegistrationStatus() != DonationRegistrationStatus.REGISTERED) {
            throw new InvalidRequestException("Only a registered donation can be paid by QR");
        }
        var campaign = donation.getDonationCampaign();
        if (campaign == null || campaign.getStatus() != DonationCampaignStatus.OPEN) {
            throw new InvalidRequestException("Donation campaign is not open");
        }
        LocalDate today = LocalDate.now();
        if (campaign.getStartDate() != null && today.isBefore(campaign.getStartDate())) {
            throw new InvalidRequestException("Donation campaign has not started");
        }
        if (campaign.getEndDate() != null && today.isAfter(campaign.getEndDate())) {
            throw new InvalidRequestException("Donation campaign has ended");
        }
        boolean open = !qrTransactions.findAllByDonationIdAndStatusIn(donationId,
                Set.of(QrTransactionStatus.PENDING, QrTransactionStatus.NEEDS_PROCESSING)).isEmpty();
        if (open) {
            throw new InvalidRequestException("Donation already has an unfinished QR transaction");
        }
        QrTransaction saved = qrTransactions.save(QrTransaction.builder()
                .donation(donation)
                .amountVnd(Math.round(donation.getAmount()))
                .status(QrTransactionStatus.PENDING)
                .gatewayTxCode(newGatewayTxCode())
                .expiresAt(LocalDateTime.now().plusMinutes(10))
                .build());
        record(saved, "CREATE_QR", "donationId: -> " + donationId + "; amountVnd: -> " + saved.getAmountVnd()
                + "; status: -> PENDING");
        return toResponse(saved);
    }

    /** Xử lý callback giả lập từ cổng theo bảng quyết định ba biến ở javadoc lớp (kênh người dùng đăng nhập). */
    public QrTransactionResponse confirm(Integer qrId, QrConfirmRequest request) {
        return doConfirm(qrId, request, true);
    }

    /**
     * C3 (UC042): nhánh xác thực callback riêng cho cổng thanh toán — đối chiếu token chia sẻ
     * cấu hình (qr.callback-token) thay cho phiên đăng nhập/phạm vi hộ; logic bảng quyết định dùng chung.
     */
    public QrTransactionResponse confirmFromGateway(Integer qrId, QrConfirmRequest request, String presentedToken) {
        if (callbackToken == null || callbackToken.isBlank()) {
            throw new InvalidRequestException("QR gateway callback channel is not configured");
        }
        if (presentedToken == null || !callbackToken.equals(presentedToken)) {
            throw new com.bluemoon.apartment.common.error.UnauthenticatedException("Invalid QR callback token");
        }
        return doConfirm(qrId, request, false);
    }

    private QrTransactionResponse doConfirm(Integer qrId, QrConfirmRequest request, boolean checkHouseholdScope) {
        QrTransaction qr = load(qrId);
        Integer householdId = qr.getInvoice() != null
                ? qr.getInvoice().getHousehold().getId()
                : qr.getDonation() == null ? null : qr.getDonation().getHousehold().getId();
        if (checkHouseholdScope && householdId != null) {
            accountScope.requireHouseholdAccess(householdId);
        }
        if (qr.getStatus() != QrTransactionStatus.PENDING) {
            throw new InvalidRequestException("QR transaction is already finished");
        }
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime paidAt = request.paidAt() == null ? now : request.paidAt();
        boolean gatewaySuccess = Boolean.TRUE.equals(request.gatewaySuccess());
        qr.setGatewaySuccess(gatewaySuccess);
        qr.setGatewayPaidAt(paidAt);
        if (request.gatewayTxCode() != null && !request.gatewayTxCode().isBlank()) {
            qr.setGatewayTxCode(request.gatewayTxCode());
        }

        String confirmDetails = "gatewayTxCode: -> " + qr.getGatewayTxCode();
        if (!gatewaySuccess) {
            qr.setStatus(now.isAfter(qr.getExpiresAt()) ? QrTransactionStatus.EXPIRED : QrTransactionStatus.FAILED);
            return saveAndRespond(qr, "CONFIRM_QR", confirmDetails + "; status: -> " + qr.getStatus());
        }
        boolean paidBeforeExpiry = !paidAt.isAfter(qr.getExpiresAt());
        if (!paidBeforeExpiry) {
            qr.setStatus(QrTransactionStatus.NEEDS_REFUND);
            return saveAndRespond(qr, "CONFIRM_QR", confirmDetails + "; status: -> NEEDS_REFUND");
        }
        if (now.isAfter(qr.getExpiresAt())) {
            qr.setStatus(QrTransactionStatus.NEEDS_PROCESSING);
            return saveAndRespond(qr, "CONFIRM_QR", confirmDetails + "; status: -> NEEDS_PROCESSING");
        }
        apply(qr);
        return saveAndRespond(qr, "CONFIRM_QR", confirmDetails + "; status: -> APPLIED");
    }

    /** Hết hạn QR đang chờ mà không có callback. */
    public QrTransactionResponse expire(Integer qrId) {
        QrTransaction qr = load(qrId);
        if (qr.getStatus() != QrTransactionStatus.PENDING) {
            throw new InvalidRequestException("QR transaction is not pending");
        }
        if (!LocalDateTime.now().isAfter(qr.getExpiresAt())) {
            throw new InvalidRequestException("QR transaction has not expired yet");
        }
        qr.setStatus(QrTransactionStatus.EXPIRED);
        return saveAndRespond(qr, "EXPIRE_QR", "status: PENDING -> EXPIRED");
    }

    /** BQT xử lý giao dịch cần xử lý: APPLY ghi nhận nộp như callback đúng hạn, REFUND chuyển cần hoàn tiền. */
    public QrTransactionResponse resolve(Integer qrId, String action) {
        QrTransaction qr = load(qrId);
        if (qr.getStatus() != QrTransactionStatus.NEEDS_PROCESSING) {
            throw new InvalidRequestException("QR transaction does not need processing");
        }
        if ("APPLY".equalsIgnoreCase(action)) {
            apply(qr);
        } else if ("REFUND".equalsIgnoreCase(action)) {
            qr.setStatus(QrTransactionStatus.NEEDS_REFUND);
        } else {
            throw new InvalidRequestException("Action must be APPLY or REFUND");
        }
        return saveAndRespond(qr, "RESOLVE_QR", "action: -> " + action + "; status: -> " + qr.getStatus());
    }

    /** Xác nhận đã hoàn tiền ngoài hệ thống kèm mã giao dịch (yêu cầu tối thiểu của SRS UC042). */
    public QrTransactionResponse confirmRefund(Integer qrId, QrRefundRequest request) {
        QrTransaction qr = load(qrId);
        if (qr.getStatus() != QrTransactionStatus.NEEDS_REFUND) {
            throw new InvalidRequestException("QR transaction does not need a refund");
        }
        if (!Boolean.TRUE.equals(request.confirmedExternally())) {
            throw new InvalidRequestException("External refund confirmation is required");
        }
        qr.setRefundTxCode(request.refundTxCode().trim());
        qr.setStatus(QrTransactionStatus.REFUNDED);
        return saveAndRespond(qr, "CONFIRM_REFUND", "refundTxCode: -> " + qr.getRefundTxCode());
    }

    private void apply(QrTransaction qr) {
        if (qr.getInvoice() != null) {
            // C3 (UC042): chỉ áp đúng các Khoản thu đã chọn lúc tạo QR (giao dịch cũ không chọn thì toàn bộ chưa nộp).
            List<Integer> wanted = qr.getFeeCollectionIds() == null ? List.of() : qr.getFeeCollectionIds();
            List<Integer> unpaidIds = collections.findAllByFeeBatchId(qr.getInvoice().getFeeBatch().getId()).stream()
                    .filter(c -> c.getHousehold().getId().equals(qr.getInvoice().getHousehold().getId()))
                    .filter(c -> !Boolean.TRUE.equals(c.getVoided()) && !Boolean.TRUE.equals(c.getIsPaid()))
                    .filter(c -> wanted.isEmpty() || wanted.contains(c.getId()))
                    .map(FeeCollection::getId)
                    .toList();
            PaymentRecord payment = payments.applyToInvoice(qr.getInvoice(), unpaidIds,
                    PaymentMethod.QR, qr.getGatewayTxCode());
            qr.setPaymentRecord(payment);
        } else if (qr.getDonation() != null) {
            PaymentRecord payment = payments.applyToDonation(qr.getDonation(), qr.getGatewayTxCode());
            qr.setPaymentRecord(payment);
        }
        qr.setStatus(QrTransactionStatus.APPLIED);
    }

    private void requireNoOpenQrForInvoice(Integer invoiceId) {
        boolean open = !qrTransactions.findAllByInvoiceIdAndStatusIn(invoiceId,
                Set.of(QrTransactionStatus.PENDING, QrTransactionStatus.NEEDS_PROCESSING)).isEmpty();
        if (open) {
            throw new InvalidRequestException("Invoice already has an unfinished QR transaction");
        }
    }

    /** UC042: cư dân/admin xem trạng thái giao dịch QR (kiểm tra kết quả sau khi quét). */
    @Transactional(readOnly = true)
    public QrTransactionResponse getById(Integer id) {
        QrTransaction qr = load(id);
        Integer householdId = qr.getInvoice() != null
                ? qr.getInvoice().getHousehold().getId()
                : qr.getDonation() == null ? null : qr.getDonation().getHousehold().getId();
        if (householdId != null) {
            accountScope.requireHouseholdAccess(householdId);
        }
        return toResponse(qr);
    }

    private QrTransaction load(Integer id) {
        return qrTransactions.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("QR transaction not found with id: " + id));
    }

    private QrTransactionResponse toResponse(QrTransaction qr) {
        String payload = qr.getStatus() == QrTransactionStatus.PENDING
                ? "BLUEMOON|QR|TX:" + qr.getGatewayTxCode() + "|AMOUNT:" + qr.getAmountVnd()
                        + "|EXP:" + qr.getExpiresAt()
                : null;
        return new QrTransactionResponse(qr.getId(),
                qr.getInvoice() == null ? null : qr.getInvoice().getId(),
                qr.getDonation() == null ? null : qr.getDonation().getId(),
                qr.getAmountVnd(), qr.getStatus(), qr.getExpiresAt(), qr.getGatewayTxCode(),
                qr.getPaymentRecord() == null ? null : qr.getPaymentRecord().getId(), qr.getCreatedAt(), payload);
    }
}
