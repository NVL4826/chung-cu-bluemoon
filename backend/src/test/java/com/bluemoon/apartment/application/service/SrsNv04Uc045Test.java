package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.response.HouseholdPaymentStatus;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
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
import com.bluemoon.apartment.domain.vocabulary.PaymentMethod;
import com.bluemoon.apartment.domain.vocabulary.PaymentStatus;
import com.bluemoon.apartment.domain.vocabulary.QrTransactionStatus;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Đối chiếu SRS NV04/UC045: bảng tình trạng nộp theo hộ trong đợt thu — tổng theo hộ loại
 * Khoản thu đã bị vô hiệu, cột trạng thái hoá đơn theo quy tắc ưu tiên, chi tiết hộ với ghi
 * nhận hiệu lực gần nhất, giao dịch QR chưa chốt và lịch sử ghi nhận đã huỷ.
 */
class SrsNv04Uc045Test {

    private static class Fixture {
        final FeeBatch batch = FeeBatch.builder().id(1).name("Dot 12/2026").period(YearMonth.of(2026, 12))
                .dueDate(LocalDate.of(2026, 12, 10)).status(FeeBatchStatus.ISSUED).build();
        final FeeType area = FeeType.builder().id(10).name("Phi dien tich").build();
        final FeeType vehicle = FeeType.builder().id(11).name("Phi gui xe").build();

        final Household h1 = Household.builder().id(1).householdCode("HH01").apartmentNumber("101")
                .ownerName("Nguyen Van A").build();
        final Household h2 = Household.builder().id(2).householdCode("HH02").apartmentNumber("102")
                .ownerName("Tran Thi B").build();
        final Household h3 = Household.builder().id(3).householdCode("HH03").apartmentNumber("103")
                .ownerName("Le Van C").build();

        final List<FeeCollection> collections = new ArrayList<>();
        final List<Invoice> invoices = new ArrayList<>();
        final List<PaymentItem> paymentItems = new ArrayList<>();
        final List<QrTransaction> qrs = new ArrayList<>();

        final FeeCollection c1;
        final FeeCollection c2;
        final FeeCollection c3Voided;
        final FeeCollection c4;
        final FeeCollection c5;

        final Invoice inv1;
        final Invoice inv3Cancelled;

        final HouseholdPaymentStatusService service;

        Fixture() {
            c1 = collection(1, h1, area, 100_000, true);
            c2 = collection(2, h1, vehicle, 50_000, false);
            c3Voided = collection(3, h1, vehicle, 70_000, false);
            c3Voided.setVoided(true);
            c4 = collection(4, h2, area, 200_000, false);
            c5 = collection(5, h3, area, 300_000, true);

            inv1 = Invoice.builder().id(21).code("HD-1").feeBatch(batch).household(h1)
                    .status(InvoiceStatus.PARTIALLY_PAID).totalAmount(150_000.0)
                    .createdAt(LocalDateTime.of(2026, 12, 1, 8, 0)).build();
            inv3Cancelled = Invoice.builder().id(23).code("HD-3").feeBatch(batch).household(h3)
                    .status(InvoiceStatus.CANCELLED).totalAmount(300_000.0)
                    .cancelledReason("lap sai ho").createdAt(LocalDateTime.of(2026, 12, 1, 9, 0)).build();
            invoices.add(inv1);
            invoices.add(inv3Cancelled);

            // c1 có hai ghi nhận hiệu lực (cũ, mới): chi tiết phải lấy bản gần nhất.
            PaymentRecord older = payment(301, inv1, PaymentMethod.CASH, PaymentStatus.EFFECTIVE,
                    "admin-cu", LocalDateTime.of(2026, 12, 2, 9, 0), null);
            PaymentRecord latest = payment(302, inv1, PaymentMethod.CASH, PaymentStatus.EFFECTIVE,
                    "admin-moi", LocalDateTime.of(2026, 12, 3, 9, 0), null);
            item(older, c1);
            item(latest, c1);
            // c4 từng bị huỷ ghi nhận, đang mở lại chưa nộp.
            PaymentRecord cancelled = payment(303, null, PaymentMethod.CASH, PaymentStatus.CANCELLED,
                    "admin-huy", LocalDateTime.of(2026, 12, 2, 10, 0), null);
            cancelled.setCancelReason("ghi nham so tien");
            cancelled.setCancelledBy("truong ban");
            cancelled.setCancelledAt(LocalDateTime.of(2026, 12, 2, 11, 30));
            item(cancelled, c4);
            // c5 đã nộp hiệu lực gắn hoá đơn đã huỷ về mặt dữ liệu thử nghiệm (kiểm quy tắc ưu tiên cột hoá đơn).
            PaymentRecord p5 = payment(304, inv3Cancelled, PaymentMethod.QR, PaymentStatus.EFFECTIVE,
                    "resident", LocalDateTime.of(2026, 12, 4, 9, 0), "TXN-900");
            item(p5, c5);

            // QR chưa chốt trên hoá đơn của h1 (PENDING) và QR đã chốt (APPLIED, không hiển thị ở UC045).
            qrs.add(QrTransaction.builder().id(401).invoice(inv1).amountVnd(50_000L)
                    .status(QrTransactionStatus.PENDING)
                    .createdAt(LocalDateTime.of(2026, 12, 5, 9, 0))
                    .expiresAt(LocalDateTime.of(2026, 12, 5, 9, 10)).build());
            qrs.add(QrTransaction.builder().id(402).invoice(inv1).amountVnd(100_000L)
                    .status(QrTransactionStatus.APPLIED).gatewayTxCode("TXN-100")
                    .createdAt(LocalDateTime.of(2026, 12, 3, 8, 0))
                    .expiresAt(LocalDateTime.of(2026, 12, 3, 8, 10)).build());

            FeeBatchRepository batchRepo = mock(FeeBatchRepository.class);
            when(batchRepo.findById(1)).thenReturn(Optional.of(batch));
            when(batchRepo.findById(2)).thenReturn(Optional.of(FeeBatch.builder().id(2).name("Draft")
                    .period(YearMonth.of(2026, 12)).status(FeeBatchStatus.DRAFT).build()));

            FeeCollectionRepository collectionRepo = mock(FeeCollectionRepository.class);
            when(collectionRepo.findAllByFeeBatchId(1)).thenReturn(collections);

            InvoiceRepository invoiceRepo = mock(InvoiceRepository.class);
            when(invoiceRepo.findAllByFeeBatchId(1)).thenReturn(invoices);

            PaymentItemRepository itemRepo = mock(PaymentItemRepository.class);
            when(itemRepo.findAllByFeeCollectionId(any())).thenAnswer(inv -> paymentItems.stream()
                    .filter(i -> i.getFeeCollection().getId().equals(inv.getArgument(0))).toList());

            PaymentRecordRepository paymentRepo = mock(PaymentRecordRepository.class);
            when(paymentRepo.findById(any())).thenAnswer(inv -> paymentItems.stream()
                    .map(PaymentItem::getPayment).filter(p -> p.getId().equals(inv.getArgument(0)))
                    .findFirst());

            QrTransactionRepository qrRepo = mock(QrTransactionRepository.class);
            when(qrRepo.findAllByInvoiceIdAndStatusIn(any(), any())).thenAnswer(inv -> {
                Collection<?> statuses = inv.getArgument(1);
                return qrs.stream()
                        .filter(q -> q.getInvoice() != null
                                && q.getInvoice().getId().equals(inv.getArgument(0))
                                && statuses.contains(q.getStatus()))
                        .toList();
            });

            this.service = new HouseholdPaymentStatusService(batchRepo, collectionRepo, invoiceRepo,
                    itemRepo, paymentRepo, qrRepo);
        }

        FeeCollection collection(int id, Household household, FeeType type, double amount, boolean paid) {
            FeeCollection c = FeeCollection.builder().id(id).household(household).feeType(type)
                    .feeBatch(batch).amount(amount).isPaid(paid).voided(false)
                    .dueDate(batch.getDueDate())
                    .snapshotApartmentNumber(household.getApartmentNumber())
                    .snapshotHeadName(household.getOwnerName()).createdBy("system").build();
            collections.add(c);
            return c;
        }

        PaymentRecord payment(Integer id, Invoice invoice, PaymentMethod method, PaymentStatus status,
                              String recordedBy, LocalDateTime recordedAt, String gatewayTxCode) {
            return PaymentRecord.builder().id(id).invoice(invoice).method(method).amountVnd(0L)
                    .status(status).recordedBy(recordedBy).recordedAt(recordedAt)
                    .gatewayTxCode(gatewayTxCode).build();
        }

        void item(PaymentRecord payment, FeeCollection collection) {
            paymentItems.add(PaymentItem.builder().payment(payment).feeCollection(collection)
                    .amountVnd(Math.round(collection.getAmount())).build());
        }
    }

    private static HouseholdPaymentStatus.HouseholdRow row(HouseholdPaymentStatus.View view, int householdId) {
        return view.rows().stream().filter(r -> r.householdId() == householdId).findFirst().orElseThrow();
    }

    @Test
    void listShowsHouseholdTotalsExcludingVoidedSortedByApartment() {
        Fixture f = new Fixture();
        var view = f.service.list(1, null, null);

        assertEquals(3, view.rows().size());
        assertEquals(List.of("101", "102", "103"),
                view.rows().stream().map(HouseholdPaymentStatus.HouseholdRow::apartmentNumber).toList());

        var r1 = row(view, 1);
        assertEquals(150_000, r1.requiredVnd()); // khoản vô hiệu 70.000 không tính vào tổng hộ
        assertEquals(100_000, r1.paidVnd());
        assertEquals(50_000, r1.outstandingVnd());
        assertEquals("PARTIALLY_PAID", r1.status());
        assertEquals("PARTIALLY_PAID", r1.invoiceStatus());

        var r2 = row(view, 2);
        assertEquals(200_000, r2.requiredVnd());
        assertEquals(0, r2.paidVnd());
        assertEquals("NOT_PAID", r2.status());
        assertEquals("NOT_CREATED", r2.invoiceStatus()); // chưa lập hoá đơn nào

        var r3 = row(view, 3);
        assertEquals("PAID", r3.status());
        assertEquals("CANCELLED", r3.invoiceStatus()); // chỉ còn hoá đơn đã huỷ: không lộ lý do huỷ
    }

    @Test
    void listFiltersBySnapshotKeywordAndAggregateStatus() {
        Fixture f = new Fixture();

        var byApartment = f.service.list(1, "102", null);
        assertEquals(1, byApartment.rows().size());
        assertEquals(2, byApartment.rows().get(0).householdId());

        var byHead = f.service.list(1, "tran thi", null); // không phân biệt hoa thường, theo snapshot
        assertEquals(1, byHead.rows().size());
        assertEquals(2, byHead.rows().get(0).householdId());

        var paidOnly = f.service.list(1, null, "PAID");
        assertEquals(1, paidOnly.rows().size());
        assertEquals(3, paidOnly.rows().get(0).householdId());

        var none = f.service.list(1, "khong-ton-tai", null);
        assertEquals(0, none.rows().size());
    }

    @Test
    void detailShowsLatestEffectivePaymentUnfinishedQrAndReplacedLabel() {
        Fixture f = new Fixture();
        var detail = f.service.detail(1, 1);

        assertEquals(150_000, detail.requiredVnd());
        assertEquals(100_000, detail.paidVnd());
        assertEquals(50_000, detail.outstandingVnd());
        assertEquals("PARTIALLY_PAID", detail.status());
        assertEquals("PARTIALLY_PAID", detail.invoiceStatus());
        assertEquals(3, detail.items().size());

        var paidItem = detail.items().stream()
                .filter(i -> i.feeCollectionId() == 1).findFirst().orElseThrow();
        assertEquals("PAID", paidItem.status());
        assertEquals("admin-moi", paidItem.latestEffectivePayment().recordedBy());
        assertEquals(LocalDateTime.of(2026, 12, 3, 9, 0), paidItem.latestEffectivePayment().recordedAt());
        // Khoản đã nộp kênh khác vẫn kèm giao dịch QR chưa chốt của hoá đơn.
        assertEquals(1, paidItem.unfinishedQrTransactions().size());
        assertEquals(401, paidItem.unfinishedQrTransactions().get(0).qrTransactionId());

        var unpaidItem = detail.items().stream()
                .filter(i -> i.feeCollectionId() == 2).findFirst().orElseThrow();
        assertEquals("UNPAID", unpaidItem.status());
        assertNull(unpaidItem.latestEffectivePayment());
        var qr = unpaidItem.unfinishedQrTransactions().get(0);
        assertEquals(QrTransactionStatus.PENDING.name(), qr.status());
        assertNull(qr.gatewayTxCode());
        assertEquals(LocalDateTime.of(2026, 12, 5, 9, 0), qr.createdAt());
        assertEquals(LocalDateTime.of(2026, 12, 5, 9, 10), qr.expiresAt()); // hạn chờ 10 phút
        assertEquals(50_000, qr.amountVnd());

        var replacedItem = detail.items().stream()
                .filter(i -> i.feeCollectionId() == 3).findFirst().orElseThrow();
        assertEquals("REPLACED", replacedItem.status());
        assertEquals(70_000, replacedItem.requiredVnd()); // vẫn hiện số tiền đã lập để đối chiếu
        assertNull(replacedItem.latestEffectivePayment());
        assertTrue(replacedItem.unfinishedQrTransactions().isEmpty());

        // Giao dịch đã chốt (APPLIED) không nằm trong danh sách chưa chốt.
        assertEquals(1, detail.unfinishedQrTransactions().size());
        assertEquals(401, detail.unfinishedQrTransactions().get(0).qrTransactionId());
    }

    @Test
    void detailShowsCancelledPaymentHistory() {
        Fixture f = new Fixture();
        var detail = f.service.detail(1, 2);

        assertEquals(1, detail.cancelledPayments().size());
        var cancelled = detail.cancelledPayments().get(0);
        assertEquals(303, cancelled.paymentId());
        assertEquals(4, cancelled.feeCollectionId());
        assertEquals("ghi nham so tien", cancelled.cancelReason());
        assertEquals("truong ban", cancelled.cancelledBy());
        assertEquals(LocalDateTime.of(2026, 12, 2, 11, 30), cancelled.cancelledAt());

        var item = detail.items().get(0);
        assertEquals("UNPAID", item.status()); // huỷ ghi nhận mở lại khoản chưa nộp
        assertNull(item.latestEffectivePayment());
    }

    @Test
    void draftBatchAndUnknownHouseholdAreRejected() {
        Fixture f = new Fixture();
        assertEquals("Fee batch has not been issued", assertThrows(InvalidRequestException.class,
                () -> f.service.list(2, null, null)).getMessage());
        assertEquals("Fee batch has not been issued", assertThrows(InvalidRequestException.class,
                () -> f.service.detail(2, 1)).getMessage());
        assertThrows(EntityNotFoundException.class, () -> f.service.detail(1, 99));
        assertThrows(EntityNotFoundException.class, () -> f.service.list(99, null, null));
    }
}
