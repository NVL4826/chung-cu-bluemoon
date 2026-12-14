package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.CancelInvoiceRequest;
import com.bluemoon.apartment.api.request.CancelPaymentRequest;
import com.bluemoon.apartment.api.request.CreateInvoiceRequest;
import com.bluemoon.apartment.api.request.QrConfirmRequest;
import com.bluemoon.apartment.api.request.QrRefundRequest;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Invoice;
import com.bluemoon.apartment.domain.entity.PaymentItem;
import com.bluemoon.apartment.domain.entity.PaymentRecord;
import com.bluemoon.apartment.domain.entity.QrTransaction;
import com.bluemoon.apartment.domain.repository.DonationRepository;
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
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Đối chiếu SRS NV04: UC039 hoá đơn, UC041 nộp tiền mặt, UC042 QR 10 phút + bảng quyết định ba biến. */
class SrsNv04Test {

    private static class Fixture {
        final List<Invoice> invoices = new ArrayList<>();
        final List<PaymentRecord> payments = new ArrayList<>();
        final List<PaymentItem> items = new ArrayList<>();
        final List<QrTransaction> qrs = new ArrayList<>();
        final List<FeeCollection> collections = new ArrayList<>();
        final AtomicInteger ids = new AtomicInteger(100);

        final Household household = Household.builder().id(1).householdCode("HH01").build();
        final FeeBatch batch = FeeBatch.builder().id(1).status(FeeBatchStatus.ISSUED).build();
        final FeeType feeType = FeeType.builder().id(10).name("Area fee").build();
        final FeeCollection c1;
        final FeeCollection c2;

        final InvoiceService invoiceService;
        final PaymentService paymentService;
        final QrPaymentService qrService;
        final AccountScope accountScope;
        final DonationRepository donationRepo;
        final InvoiceRepository invoiceRepo;

        Fixture() {
            c1 = collection(1, 100_000.0);
            c2 = collection(2, 50_000.0);
            collections.add(c1);
            collections.add(c2);

            this.invoiceRepo = mock(InvoiceRepository.class);
            InvoiceRepository invoiceRepo = this.invoiceRepo;
            when(invoiceRepo.save(any())).thenAnswer(inv -> {
                Invoice i = inv.getArgument(0);
                if (i.getId() == null) i.setId(ids.incrementAndGet());
                if (!invoices.contains(i)) invoices.add(i);
                return i;
            });
            when(invoiceRepo.findById(any())).thenAnswer(inv -> invoices.stream()
                    .filter(i -> i.getId().equals(inv.getArgument(0))).findFirst());
            when(invoiceRepo.findByCode(any())).thenAnswer(inv -> invoices.stream()
                    .filter(i -> i.getCode().equals(inv.getArgument(0))).findFirst());
            when(invoiceRepo.existsByFeeBatchIdAndHouseholdIdAndStatusNot(any(), any(), any()))
                    .thenAnswer(inv -> invoices.stream().anyMatch(i ->
                            i.getFeeBatch().getId().equals(inv.getArgument(0))
                                    && i.getHousehold().getId().equals(inv.getArgument(1))
                                    && i.getStatus() != inv.getArgument(2)));
            when(invoiceRepo.findAllByHouseholdId(any())).thenAnswer(inv -> invoices.stream()
                    .filter(i -> i.getHousehold().getId().equals(inv.getArgument(0))).toList());

            FeeBatchRepository batchRepo = mock(FeeBatchRepository.class);
            when(batchRepo.findById(1)).thenReturn(Optional.of(batch));

            HouseholdRepository householdRepo = mock(HouseholdRepository.class);
            when(householdRepo.findById(1)).thenReturn(Optional.of(household));
            when(householdRepo.existsById(1)).thenReturn(true);

            FeeCollectionRepository collectionRepo = mock(FeeCollectionRepository.class);
            when(collectionRepo.findAllByFeeBatchId(any())).thenAnswer(inv -> collections.stream()
                    .filter(c -> c.getFeeBatch() != null && c.getFeeBatch().getId().equals(inv.getArgument(0)))
                    .toList());
            when(collectionRepo.findById(any())).thenAnswer(inv -> collections.stream()
                    .filter(c -> c.getId().equals(inv.getArgument(0))).findFirst());
            when(collectionRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));
            // C2: claim nguyên tử theo trạng thái hiện tại của khoản trong fixture.
            when(collectionRepo.markPaidIfUnpaid(any(), any(), any(), any())).thenAnswer(inv -> collections.stream()
                    .filter(c -> c.getId().equals(inv.getArgument(0))
                            && !Boolean.TRUE.equals(c.getIsPaid()) && !Boolean.TRUE.equals(c.getVoided()))
                    .findFirst().map(c -> 1).orElse(0));

            PaymentRecordRepository paymentRepo = mock(PaymentRecordRepository.class);
            when(paymentRepo.save(any())).thenAnswer(inv -> {
                PaymentRecord p = inv.getArgument(0);
                if (p.getId() == null) p.setId(ids.incrementAndGet());
                if (!payments.contains(p)) payments.add(p);
                return p;
            });
            when(paymentRepo.findById(any())).thenAnswer(inv -> payments.stream()
                    .filter(p -> p.getId().equals(inv.getArgument(0))).findFirst());
            when(paymentRepo.findAllByInvoiceId(any())).thenAnswer(inv -> payments.stream()
                    .filter(p -> p.getInvoice() != null && p.getInvoice().getId().equals(inv.getArgument(0)))
                    .toList());
            when(paymentRepo.existsByInvoiceIdAndStatus(any(), any())).thenAnswer(inv -> payments.stream()
                    .anyMatch(p -> p.getInvoice() != null && p.getInvoice().getId().equals(inv.getArgument(0))
                            && p.getStatus() == inv.getArgument(1)));

            PaymentItemRepository itemRepo = mock(PaymentItemRepository.class);
            when(itemRepo.save(any())).thenAnswer(inv -> {
                PaymentItem item = inv.getArgument(0);
                items.add(item);
                return item;
            });
            when(itemRepo.findAllByPaymentId(any())).thenAnswer(inv -> items.stream()
                    .filter(i -> i.getPayment().getId() != null
                            && i.getPayment().getId().equals(inv.getArgument(0)))
                    .toList());

            QrTransactionRepository qrRepo = mock(QrTransactionRepository.class);
            when(qrRepo.save(any())).thenAnswer(inv -> {
                QrTransaction q = inv.getArgument(0);
                if (q.getId() == null) q.setId(ids.incrementAndGet());
                if (!qrs.contains(q)) qrs.add(q);
                return q;
            });
            when(qrRepo.findById(any())).thenAnswer(inv -> qrs.stream()
                    .filter(q -> q.getId().equals(inv.getArgument(0))).findFirst());
            when(qrRepo.findAllByInvoiceIdAndStatusIn(any(), any())).thenAnswer(inv -> qrs.stream()
                    .filter(q -> q.getInvoice() != null && q.getInvoice().getId().equals(inv.getArgument(0))
                            && ((java.util.Collection<?>) inv.getArgument(1)).contains(q.getStatus()))
                    .toList());
            when(qrRepo.findAllByDonationIdAndStatusIn(any(), any())).thenReturn(List.of());

            AccountScope scope = mock(AccountScope.class);
            this.accountScope = scope;
            this.donationRepo = mock(DonationRepository.class);
            this.invoiceService = new InvoiceService(invoiceRepo, batchRepo, householdRepo,
                    collectionRepo, paymentRepo, itemRepo, qrRepo, scope);
            this.paymentService = new PaymentService(invoiceRepo, paymentRepo, itemRepo, collectionRepo);
            this.qrService = new QrPaymentService(qrRepo, invoiceRepo, collectionRepo,
                    donationRepo, paymentService, scope);
        }

        FeeCollection collection(int id, double amount) {
            return FeeCollection.builder().id(id).household(household).feeType(feeType)
                    .feeBatch(batch).amount(amount).isPaid(false).voided(false)
                    .createdBy("test").build();
        }

        Invoice createInvoice() {
            return invoices.isEmpty()
                    ? invoiceService.create(new CreateInvoiceRequest(1, 1)).id() == null ? null
                            : invoices.get(0)
                    : invoices.get(invoices.size() - 1);
        }
    }

    @Test
    void invoiceListingFiltersByBatchHouseholdStatusAndResidentScope() {
        Fixture f = new Fixture();
        f.invoiceService.create(new CreateInvoiceRequest(1, 1));
        when(f.invoiceRepo.findAll()).thenReturn(f.invoices);

        when(f.accountScope.isAdmin()).thenReturn(false);
        when(f.accountScope.requireHousehold()).thenReturn(f.household);
        assertEquals(1, f.invoiceService.list(null, null, null).size());
        assertEquals(1, f.invoiceService.list(1, 1, InvoiceStatus.UNPAID).size());
        assertEquals(0, f.invoiceService.list(1, 1, InvoiceStatus.PAID).size());
        assertThrows(InvalidRequestException.class,
                () -> f.invoiceService.list(null, 2, null));

        when(f.accountScope.isAdmin()).thenReturn(true);
        assertEquals(0, f.invoiceService.list(2, null, null).size());
    }

    @Test
    void invoiceDetailKeepsReplacedItemsAndCancellationAudit() {
        Fixture f = new Fixture();
        f.batch.setReplacedByBatchId(99);
        f.collections.add(FeeCollection.builder().id(3).household(f.household).feeType(f.feeType)
                .feeBatch(f.batch).amount(40_000.0).isPaid(false).voided(true).createdBy("test").build());
        var created = f.invoiceService.create(new CreateInvoiceRequest(1, 1));
        assertEquals(150_000.0, created.totalAmount());

        var detail = f.invoiceService.getById(created.id());
        assertEquals(3, detail.items().size());
        assertTrue(detail.items().stream().anyMatch(i -> Boolean.TRUE.equals(i.replaced())));

        var cancelled = f.invoiceService.cancel(created.id(), new CancelInvoiceRequest("sai"));
        assertEquals("sai", cancelled.cancelledReason());
        assertNotNull(cancelled.cancelledBy());
        assertNotNull(cancelled.cancelledAt());
    }

    @Test
    void invoiceReadsAndQrCreationApplyHouseholdScope() {
        Fixture f = new Fixture();
        f.invoiceService.create(new CreateInvoiceRequest(1, 1));
        Invoice invoice = f.invoices.get(0);

        org.mockito.Mockito.doThrow(new InvalidRequestException("Resource does not belong to your household"))
                .when(f.accountScope).requireHouseholdAccess(org.mockito.ArgumentMatchers.anyInt());
        assertThrows(InvalidRequestException.class, () -> f.invoiceService.listByHousehold(2));
        assertThrows(InvalidRequestException.class, () -> f.invoiceService.getById(invoice.getId()));
        assertThrows(InvalidRequestException.class, () -> f.qrService.createForInvoice(invoice.getId()));

        org.mockito.Mockito.doThrow(new InvalidRequestException("Resource does not belong to your household"))
                .when(f.accountScope).requireHouseholdAccess(9);
        var closedCampaign = com.bluemoon.apartment.domain.entity.DonationCampaign.builder()
                .id(1).name("Closed").status(
                        com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus.CLOSED).build();
        var foreignDonation = com.bluemoon.apartment.domain.entity.Donation.builder()
                .id(5).household(Household.builder().id(9).build())
                .donationCampaign(closedCampaign).amount(100_000.0).build();
        when(f.donationRepo.findById(5)).thenReturn(Optional.of(foreignDonation));
        assertThrows(InvalidRequestException.class, () -> f.qrService.createForDonation(5));
    }

    @Test
    void invoiceUniquePerHouseholdBatchAndReissueAfterCancel() {
        Fixture f = new Fixture();
        var created = f.invoiceService.create(new CreateInvoiceRequest(1, 1));
        assertEquals(150_000.0, created.totalAmount());
        assertEquals(InvoiceStatus.UNPAID, created.status());
        Invoice invoice = f.invoices.get(0);

        assertThrows(InvalidRequestException.class,
                () -> f.invoiceService.create(new CreateInvoiceRequest(1, 1)));

        // QR đang chờ khóa hủy hoá đơn
        var qr = f.qrService.createForInvoice(invoice.getId());
        assertEquals(QrTransactionStatus.PENDING, qr.status());
        assertThrows(InvalidRequestException.class, () -> f.qrService.createForInvoice(invoice.getId()));
        assertThrows(InvalidRequestException.class, () -> f.invoiceService.cancel(invoice.getId(),
                new CancelInvoiceRequest("wrong household")));

        // Callback thất bại trong hạn -> FAILED, sau đó hủy được và lập lại hoá đơn mới
        f.qrService.confirm(qr.id(), new QrConfirmRequest(false, LocalDateTime.now(), "TX-FAIL"));
        var cancelled = f.invoiceService.cancel(invoice.getId(), new CancelInvoiceRequest("wrong household"));
        assertEquals(InvoiceStatus.CANCELLED, cancelled.status());
        assertEquals("wrong household", cancelled.cancelledReason());

        var reissued = f.invoiceService.create(new CreateInvoiceRequest(1, 1));
        assertFalse(reissued.id().equals(invoice.getId()));
    }

    @Test
    void cashPaymentPaysExactItemsAndCancelReopensThem() {
        Fixture f = new Fixture();
        f.invoiceService.create(new CreateInvoiceRequest(1, 1));
        Invoice invoice = f.invoices.get(0);

        var payment = f.paymentService.recordCash(invoice.getId(), List.of(f.c1.getId()));
        assertEquals(100_000L, payment.amountVnd());
        assertTrue(f.c1.getIsPaid());
        assertEquals(InvoiceStatus.PARTIALLY_PAID, invoice.getStatus());

        assertThrows(InvalidRequestException.class,
                () -> f.paymentService.recordCash(invoice.getId(), List.of(f.c1.getId())));

        var cancelled = f.paymentService.cancelPayment(payment.id(),
                new CancelPaymentRequest("counted wrong", null, null));
        assertEquals(PaymentStatus.CANCELLED, cancelled.status());
        assertFalse(f.c1.getIsPaid());
        assertEquals(InvoiceStatus.UNPAID, invoice.getStatus());
    }

    @Test
    void qrSuccessInTimeAppliesAndInvoicePaid() {
        Fixture f = new Fixture();
        f.invoiceService.create(new CreateInvoiceRequest(1, 1));
        Invoice invoice = f.invoices.get(0);

        var qr = f.qrService.createForInvoice(invoice.getId());
        assertEquals(150_000L, qr.amountVnd());
        var confirmed = f.qrService.confirm(qr.id(), new QrConfirmRequest(
                true, LocalDateTime.now().minusMinutes(1), "TX-OK"));
        assertEquals(QrTransactionStatus.APPLIED, confirmed.status());
        assertTrue(f.c1.getIsPaid() && f.c2.getIsPaid());
        assertEquals(InvoiceStatus.PAID, invoice.getStatus());

        // Hủy ghi nhận QR bắt buộc bằng chứng hoàn tiền + mã giao dịch
        Integer paymentId = confirmed.paymentRecordId();
        assertThrows(InvalidRequestException.class, () -> f.paymentService.cancelPayment(paymentId,
                new CancelPaymentRequest("customer refund", null, false)));
        var cancelled = f.paymentService.cancelPayment(paymentId,
                new CancelPaymentRequest("customer refund", "REF-1", true));
        assertEquals(PaymentStatus.CANCELLED, cancelled.status());
        assertEquals("REF-1", cancelled.refundTxCode());
        assertEquals(InvoiceStatus.UNPAID, invoice.getStatus());
    }

    @Test
    void qrLateCallbackNeedsProcessingAndLatePaymentNeedsRefund() {
        Fixture f = new Fixture();
        f.invoiceService.create(new CreateInvoiceRequest(1, 1));
        Invoice invoice = f.invoices.get(0);

        var qr = f.qrService.createForInvoice(invoice.getId());
        QrTransaction stored = f.qrs.get(0);
        LocalDateTime expiry = LocalDateTime.now().minusMinutes(1);
        stored.setExpiresAt(expiry);
        // Trả tiền tại cổng trước hạn QR nhưng callback xử lý sau hạn -> cần xử lý
        var late = f.qrService.confirm(qr.id(), new QrConfirmRequest(true, expiry.minusMinutes(5), "TX-LATE"));
        assertEquals(QrTransactionStatus.NEEDS_PROCESSING, late.status());
        assertFalse(f.c1.getIsPaid());
        var resolved = f.qrService.resolve(qr.id(), "APPLY");
        assertEquals(QrTransactionStatus.APPLIED, resolved.status());
        assertTrue(f.c1.getIsPaid());

        // Trường hợp khác: trả sau hạn QR -> cần hoàn tiền, xác nhận hoàn + mã giao dịch
        Fixture f2 = new Fixture();
        f2.invoiceService.create(new CreateInvoiceRequest(1, 1));
        Invoice invoice2 = f2.invoices.get(0);
        var qr2 = f2.qrService.createForInvoice(invoice2.getId());
        QrTransaction stored2 = f2.qrs.get(0);
        var needsRefund = f2.qrService.confirm(qr2.id(), new QrConfirmRequest(
                true, stored2.getExpiresAt().plusMinutes(2), "TX-TOOLATE"));
        assertEquals(QrTransactionStatus.NEEDS_REFUND, needsRefund.status());
        assertFalse(f2.c1.getIsPaid());
        var refunded = f2.qrService.confirmRefund(qr2.id(), new QrRefundRequest("REF-9", true));
        assertEquals(QrTransactionStatus.REFUNDED, refunded.status());
    }
}
