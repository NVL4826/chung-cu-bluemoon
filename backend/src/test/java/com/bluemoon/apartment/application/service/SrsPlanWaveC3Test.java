package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.CancelPaymentRequest;
import com.bluemoon.apartment.api.request.CreateFeeBatchRequest;
import com.bluemoon.apartment.api.request.FeeBatchTypeRequest;
import com.bluemoon.apartment.api.request.PopulationChangeRequest;
import com.bluemoon.apartment.api.request.QrConfirmRequest;
import com.bluemoon.apartment.api.response.ResidencyProfile;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.error.UnauthenticatedException;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeBatchType;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Invoice;
import com.bluemoon.apartment.domain.entity.PaymentRecord;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.QrTransaction;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.repository.ApartmentRepository;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchHouseholdAmountRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchTypeRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.FeeTypeRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.InvoiceRepository;
import com.bluemoon.apartment.domain.repository.OwnershipRepository;
import com.bluemoon.apartment.domain.repository.ParkingSlotRepository;
import com.bluemoon.apartment.domain.repository.PaymentItemRepository;
import com.bluemoon.apartment.domain.repository.PaymentRecordRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.QrTransactionRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.AccountSource;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;
import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;
import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.InvoiceStatus;
import com.bluemoon.apartment.domain.vocabulary.PaymentMethod;
import com.bluemoon.apartment.domain.vocabulary.PaymentStatus;
import com.bluemoon.apartment.domain.vocabulary.QrTransactionStatus;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import com.bluemoon.apartment.domain.vocabulary.VehicleStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Đợt C3 lộ trình 54 UC PARTIAL: mô hình khó + job nền (UC009/015/021/033/034/042/044/047 + UC008 phần chủ hộ khi mất). */
class SrsPlanWaveC3Test {

    // ---------- UC047/BR-NV05-02: biển thô + khoá đối chiếu ----------

    @Test
    void uc047PlateStoredRawButUniquenessAndSearchUseKey() {
        List<Vehicle> vehicles = new ArrayList<>();
        VehicleRepository vehicleRepo = mock(VehicleRepository.class);
        AtomicInteger ids = new AtomicInteger(100);
        when(vehicleRepo.save(any())).thenAnswer(inv -> {
            Vehicle v = inv.getArgument(0);
            if (v.getId() == null) v.setId(ids.incrementAndGet());
            if (!vehicles.contains(v)) vehicles.add(v);
            return v;
        });
        when(vehicleRepo.findAll()).thenAnswer(inv -> List.copyOf(vehicles));
        when(vehicleRepo.findById(any())).thenAnswer(inv -> vehicles.stream()
                .filter(v -> v.getId().equals(inv.getArgument(0))).findFirst());
        Household household = Household.builder().id(1).householdCode("HH01").apartmentNumber("101")
                .ownerName("Nguyen Van A").status(HouseholdStatus.ACTIVE).build();
        HouseholdRepository householdRepo = mock(HouseholdRepository.class);
        when(householdRepo.findById(1)).thenReturn(Optional.of(household));
        VehicleService service = new VehicleService(vehicleRepo, householdRepo,
                mock(ParkingSlotRepository.class), mock(FeeCollectionRepository.class),
                mock(com.bluemoon.apartment.domain.repository.AppUserRepository.class),
                mock(ResidencyService.class), mock(HistoryRecordService.class));

        var created = service.create(new com.bluemoon.apartment.api.request.VehicleRequest(
                1, "  ab-12 ", VehicleType.MOTORBIKE, LocalDate.now()));
        assertEquals("ab-12", created.licensePlate());
        assertEquals("ab-12", vehicles.get(0).getLicensePlate());

        // Biến thể cùng khoá (hoa/thường, gạch ngang/khoảng trắng) vẫn trùng biển.
        assertThrows(InvalidRequestException.class, () -> service.create(
                new com.bluemoon.apartment.api.request.VehicleRequest(1, "AB12", VehicleType.CAR, LocalDate.now())));
        assertEquals(1, service.search(null, null, "ab 12").size());
    }

    // ---------- UC033/UC034: thay thế đợt thu ----------

    private static class FeeBatchFixture {
        final List<FeeBatch> batches = new ArrayList<>();
        final List<FeeBatchType> batchTypes = new ArrayList<>();
        final List<FeeCollection> collections = new ArrayList<>();
        final List<Invoice> invoices = new ArrayList<>();
        final List<QrTransaction> qrs = new ArrayList<>();
        final AtomicInteger ids = new AtomicInteger(0);
        final Household h1 = Household.builder().id(1).householdCode("HH01").apartmentNumber("101")
                .areaM2(50.0).ownerName("Nguyen Van A").status(HouseholdStatus.ACTIVE).build();
        final Household h2 = Household.builder().id(2).householdCode("HH02").apartmentNumber("102")
                .areaM2(40.0).ownerName("Tran Thi B").status(HouseholdStatus.ACTIVE).build();
        final Household ended = Household.builder().id(3).householdCode("HH03").apartmentNumber("103")
                .areaM2(30.0).ownerName("Le Van C").status(HouseholdStatus.ENDED).build();
        final FeeType areaFee = FeeType.builder().id(10).name("Phi dien tich").active(true)
                .calculationType(FeeCalculationType.PER_AREA).build();
        final FeeType vehicleFee = FeeType.builder().id(11).name("Phi gui xe").active(true)
                .calculationType(FeeCalculationType.PER_VEHICLE).build();
        final HistoryRecordService history = mock(HistoryRecordService.class);
        final FeeBatchService service;

        FeeBatchFixture() {
            FeeBatchRepository batchRepo = mock(FeeBatchRepository.class);
            when(batchRepo.save(any())).thenAnswer(inv -> {
                FeeBatch b = inv.getArgument(0);
                if (b.getId() == null) b.setId(ids.incrementAndGet());
                if (!batches.contains(b)) batches.add(b);
                return b;
            });
            when(batchRepo.findById(any())).thenAnswer(inv -> batches.stream()
                    .filter(b -> b.getId().equals(inv.getArgument(0))).findFirst());
            FeeBatchTypeRepository typeRepo = mock(FeeBatchTypeRepository.class);
            when(typeRepo.save(any())).thenAnswer(inv -> {
                FeeBatchType t = inv.getArgument(0);
                if (t.getId() == null) t.setId(ids.incrementAndGet());
                if (!batchTypes.contains(t)) batchTypes.add(t);
                return t;
            });
            when(typeRepo.findAllByFeeBatchId(any())).thenAnswer(inv -> batchTypes.stream()
                    .filter(t -> t.getFeeBatch().getId().equals(inv.getArgument(0))).toList());
            doAnswer(inv -> {
                batchTypes.removeIf(t -> t.getFeeBatch().getId().equals(inv.getArgument(0)));
                return null;
            }).when(typeRepo).deleteAllByFeeBatchId(any());
            FeeTypeRepository feeTypeRepo = mock(FeeTypeRepository.class);
            when(feeTypeRepo.findById(any())).thenAnswer(inv -> {
                int id = inv.getArgument(0);
                if (id == 10) return Optional.of(areaFee);
                if (id == 11) return Optional.of(vehicleFee);
                return Optional.empty();
            });
            FeeCollectionRepository collectionRepo = mock(FeeCollectionRepository.class);
            when(collectionRepo.save(any())).thenAnswer(inv -> {
                FeeCollection c = inv.getArgument(0);
                if (c.getId() == null) c.setId(ids.incrementAndGet());
                if (!collections.contains(c)) collections.add(c);
                return c;
            });
            when(collectionRepo.findAllByFeeBatchId(any())).thenAnswer(inv -> collections.stream()
                    .filter(c -> c.getFeeBatch() != null && c.getFeeBatch().getId().equals(inv.getArgument(0)))
                    .toList());
            when(collectionRepo.findAllByHouseholdIdAndFeeTypeIdAndYearMonthAndVoidedIsFalse(any(), any(), any()))
                    .thenAnswer(inv -> collections.stream()
                            .filter(c -> c.getHousehold().getId().equals(inv.getArgument(0))
                                    && c.getFeeType().getId().equals(inv.getArgument(1))
                                    && c.getYearMonth().equals(inv.getArgument(2))
                                    && !Boolean.TRUE.equals(c.getVoided()))
                            .toList());
            HouseholdRepository householdRepo = mock(HouseholdRepository.class);
            when(householdRepo.findAll()).thenReturn(List.of(h1, h2, ended));
            when(householdRepo.findById(any())).thenAnswer(inv -> List.of(h1, h2, ended).stream()
                    .filter(h -> h.getId().equals(inv.getArgument(0))).findFirst());
            ResidentRepository residentRepo = mock(ResidentRepository.class);
            when(residentRepo.findAllByHouseholdId(any())).thenReturn(List.of());
            VehicleRepository vehicleRepo = mock(VehicleRepository.class);
            when(vehicleRepo.findAllByHouseholdId(any())).thenReturn(List.of());
            InvoiceRepository invoiceRepo = mock(InvoiceRepository.class);
            when(invoiceRepo.findAllByFeeBatchId(any())).thenAnswer(inv -> invoices.stream()
                    .filter(i -> i.getFeeBatch() != null && i.getFeeBatch().getId().equals(inv.getArgument(0)))
                    .toList());
            QrTransactionRepository qrRepo = mock(QrTransactionRepository.class);
            when(qrRepo.findAllByInvoiceIdAndStatusIn(any(), any())).thenAnswer(inv -> qrs.stream()
                    .filter(q -> q.getInvoice() != null && q.getInvoice().getId().equals(inv.getArgument(0))
                            && ((java.util.Collection<?>) inv.getArgument(1)).contains(q.getStatus()))
                    .toList());
            this.service = new FeeBatchService(batchRepo, typeRepo,
                    mock(FeeBatchHouseholdAmountRepository.class), feeTypeRepo, collectionRepo,
                    householdRepo, residentRepo, vehicleRepo, history, invoiceRepo, qrRepo);
        }

        FeeBatch issuedBatch(int id) {
            FeeBatch batch = FeeBatch.builder().id(id).name("Dot goc")
                    .period(YearMonth.of(2026, 12)).dueDate(LocalDate.now().plusDays(10))
                    .status(FeeBatchStatus.ISSUED).build();
            batches.add(batch);
            batchTypes.add(FeeBatchType.builder().id(100 + id).feeBatch(batch).feeType(areaFee)
                    .calculationType(FeeCalculationType.PER_AREA).unitPriceVnd(10_000L).build());
            return batch;
        }

        void addCollection(int id, FeeBatch batch, Household household, boolean paid) {
            collections.add(FeeCollection.builder().id(id).feeBatch(batch).household(household)
                    .feeType(areaFee).yearMonth(batch.getPeriod()).amount(100_000.0)
                    .isPaid(paid).voided(false).build());
        }

        CreateFeeBatchRequest request() {
            return new CreateFeeBatchRequest("Dot thay the", null, YearMonth.of(2026, 12),
                    LocalDate.now().plusDays(20),
                    List.of(new FeeBatchTypeRequest(10, 10_000L, null, null, null)));
        }
    }

    @Test
    void uc034ReplacementVoidsAndClosesOldOnlyAtIssue() {
        FeeBatchFixture f = new FeeBatchFixture();
        FeeBatch old = f.issuedBatch(10);
        f.addCollection(1, old, f.h1, true);
        f.addCollection(2, old, f.h2, false);

        var replacement = f.service.replace(10);
        assertEquals(FeeBatchStatus.DRAFT, replacement.status());
        assertEquals(Integer.valueOf(10), replacement.replacesBatchId());
        // Chưa phát hành: khoản chưa nộp chưa bị vô hiệu, đợt gốc chưa đóng/gắn thay thế.
        assertFalse(f.collections.get(1).getVoided());
        assertEquals(FeeBatchStatus.ISSUED, old.getStatus());
        assertNull(old.getReplacedByBatchId());

        var issued = f.service.issue(replacement.id());
        assertEquals(FeeBatchStatus.ISSUED, issued.status());
        assertTrue(f.collections.get(1).getVoided());
        assertEquals(FeeBatchStatus.CLOSED, old.getStatus());
        assertEquals(replacement.id(), old.getReplacedByBatchId());
        // Khoản đã nộp của đợt gốc giữ nguyên; đợt thay thế không sinh lại cho h1, sinh mới cho h2.
        assertFalse(f.collections.get(0).getVoided());
        long regenerated = f.collections.stream()
                .filter(c -> c.getFeeBatch().getId().equals(replacement.id()) && c.getHousehold().getId() == 2)
                .count();
        assertEquals(1, regenerated);
        long forH1 = f.collections.stream()
                .filter(c -> c.getFeeBatch().getId().equals(replacement.id()) && c.getHousehold().getId() == 1)
                .count();
        assertEquals(0, forH1);
    }

    @Test
    void uc034ReplacementIssueBlockedByActiveInvoiceOrUnfinishedQr() {
        // Hoá đơn chưa huỷ còn khoản chưa nộp trên đợt gốc.
        FeeBatchFixture f = new FeeBatchFixture();
        FeeBatch old = f.issuedBatch(10);
        f.addCollection(1, old, f.h1, false);
        f.invoices.add(Invoice.builder().id(5).code("HD-5").feeBatch(old).household(f.h1)
                .status(InvoiceStatus.UNPAID).totalAmount(100_000.0).build());
        var replacement = f.service.replace(10);
        var blocked = assertThrows(InvalidRequestException.class, () -> f.service.issue(replacement.id()));
        assertTrue(blocked.getMessage().contains("still active with unpaid items"));
        assertFalse(f.collections.get(0).getVoided());

        // QR chưa kết thúc trên hoá đơn của đợt gốc (dù hoá đơn đã nộp hết).
        FeeBatchFixture g = new FeeBatchFixture();
        FeeBatch oldG = g.issuedBatch(20);
        g.addCollection(1, oldG, g.h1, true);
        Invoice paidInvoice = Invoice.builder().id(6).code("HD-6").feeBatch(oldG).household(g.h1)
                .status(InvoiceStatus.PAID).totalAmount(100_000.0).build();
        g.invoices.add(paidInvoice);
        g.qrs.add(QrTransaction.builder().id(9).invoice(paidInvoice).amountVnd(100_000L)
                .status(QrTransactionStatus.PENDING).expiresAt(LocalDateTime.now().plusMinutes(5)).build());
        var replacementG = g.service.replace(20);
        var blockedQr = assertThrows(InvalidRequestException.class, () -> g.service.issue(replacementG.id()));
        assertTrue(blockedQr.getMessage().contains("unfinished QR transaction"));
    }

    @Test
    void uc033PreviewExplainsSkippedHouseholds() {
        FeeBatchFixture f = new FeeBatchFixture();
        FeeBatch old = f.issuedBatch(10);
        f.addCollection(1, old, f.h1, true);
        var draft = f.service.createDraft(new CreateFeeBatchRequest("Dot xem truoc", null,
                YearMonth.of(2026, 12), LocalDate.now().plusDays(20),
                List.of(new FeeBatchTypeRequest(10, 10_000L, null, null, null),
                        new FeeBatchTypeRequest(11, null, 50_000L, 200_000L, null))));
        // Đợt xem trước độc lập (không thay thế): h1 đã có khoản diện tích kỳ này ở đợt gốc -> xung đột;
        // hộ đã kết thúc và loại xe không có xe đều xuất hiện ở skipped kèm lý do.
        var preview = f.service.preview(draft.id());
        assertTrue(preview.skipped().stream().anyMatch(s -> s.householdId() == 3
                && s.reason().contains("đã kết thúc")));
        assertTrue(preview.skipped().stream().anyMatch(s -> s.feeTypeId() == 11
                && s.reason().contains("không có phương tiện")));
    }

    // ---------- UC044: tiền mặt tạo PaymentRecord + huỷ ghi nhận + danh sách chưa nộp ----------

    @Test
    void uc044CashPaymentCreatesRecordAndCancellationReopensRegistration() {
        DonationRepository donations = mock(DonationRepository.class);
        DonationCampaignRepository campaigns = mock(DonationCampaignRepository.class);
        PaymentRecordRepository payments = mock(PaymentRecordRepository.class);
        List<PaymentRecord> paymentStore = new ArrayList<>();
        AtomicInteger ids = new AtomicInteger(50);
        when(payments.save(any())).thenAnswer(inv -> {
            PaymentRecord p = inv.getArgument(0);
            if (p.getId() == null) p.setId(ids.incrementAndGet());
            paymentStore.add(p);
            return p;
        });
        when(payments.findById(any())).thenAnswer(inv -> paymentStore.stream()
                .filter(p -> p.getId().equals(inv.getArgument(0))).findFirst());
        Household household = Household.builder().id(1).householdCode("HH01").apartmentNumber("101")
                .ownerName("Nguyen Van A").build();
        DonationCampaign campaign = DonationCampaign.builder().id(7).name("Quy tet")
                .status(DonationCampaignStatus.OPEN).build();
        Donation donation = Donation.builder().id(21).household(household).donationCampaign(campaign)
                .amount(200_000.0).registrationStatus(DonationRegistrationStatus.REGISTERED).build();
        Donation paidExtra = Donation.builder().id(22).household(household).donationCampaign(campaign)
                .amount(300_000.0).registrationStatus(DonationRegistrationStatus.PAID).build();
        when(donations.findById(21)).thenReturn(Optional.of(donation));
        when(donations.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(donations.findAllByDonationCampaignId(7)).thenReturn(List.of(donation, paidExtra));
        when(campaigns.findById(7)).thenReturn(Optional.of(campaign));
        DonationService service = new DonationService(donations, mock(HouseholdRepository.class), campaigns,
                mock(QrTransactionRepository.class), mock(HistoryRecordService.class), payments);

        var unpaid = service.listRegisteredUnpaid(7, "101", null);
        assertEquals(1, unpaid.size());
        assertEquals(Integer.valueOf(21), unpaid.get(0).id());

        service.payRegistered(21);
        assertEquals(DonationRegistrationStatus.PAID, donation.getRegistrationStatus());
        assertEquals(1, paymentStore.size());
        assertEquals(PaymentMethod.CASH, paymentStore.get(0).getMethod());
        assertEquals(200_000L, paymentStore.get(0).getAmountVnd());
        assertNotNull(paymentStore.get(0).getRecordedBy());

        PaymentItemRepository paymentItems = mock(PaymentItemRepository.class);
        when(paymentItems.findAllByPaymentId(any())).thenReturn(List.of());
        PaymentService paymentService = new PaymentService(mock(InvoiceRepository.class), payments,
                paymentItems, mock(FeeCollectionRepository.class), mock(HistoryRecordService.class));
        paymentService.cancelPayment(paymentStore.get(0).getId(),
                new CancelPaymentRequest("ghi nham", null, null));
        assertEquals(DonationRegistrationStatus.REGISTERED, donation.getRegistrationStatus());
        assertEquals(PaymentStatus.CANCELLED, paymentStore.get(0).getStatus());
    }

    // ---------- UC042: chọn khoản QR + mã cổng + callback riêng ----------

    private static class QrFixture {
        final Household household = Household.builder().id(1).householdCode("HH01").build();
        final FeeType area = FeeType.builder().id(10).name("Phi dien tich").build();
        final FeeBatch batch = FeeBatch.builder().id(1).period(YearMonth.of(2026, 12))
                .status(FeeBatchStatus.ISSUED).build();
        final Invoice invoice = Invoice.builder().id(5).code("HD-5").feeBatch(batch).household(household)
                .status(InvoiceStatus.UNPAID).totalAmount(150_000.0).build();
        final FeeCollection item1 = FeeCollection.builder().id(1).household(household).feeType(area)
                .feeBatch(batch).amount(100_000.0).isPaid(false).voided(false).build();
        final FeeCollection item2 = FeeCollection.builder().id(2).household(household).feeType(area)
                .feeBatch(batch).amount(50_000.0).isPaid(false).voided(false).build();
        final List<QrTransaction> qrs = new ArrayList<>();
        final AtomicInteger ids = new AtomicInteger(0);
        final QrTransactionRepository qrRepo = mock(QrTransactionRepository.class);
        final PaymentService payments = mock(PaymentService.class);
        final AccountScope scope = mock(AccountScope.class);
        final QrPaymentService service;

        QrFixture() {
            InvoiceRepository invoices = mock(InvoiceRepository.class);
            when(invoices.findById(5)).thenReturn(Optional.of(invoice));
            FeeCollectionRepository collections = mock(FeeCollectionRepository.class);
            when(collections.findAllByFeeBatchId(1)).thenReturn(List.of(item1, item2));
            when(qrRepo.findAllByInvoiceIdAndStatusIn(any(), any())).thenReturn(List.of());
            when(qrRepo.save(any())).thenAnswer(inv -> {
                QrTransaction q = inv.getArgument(0);
                if (q.getId() == null) q.setId(ids.incrementAndGet());
                if (!qrs.contains(q)) qrs.add(q);
                return q;
            });
            when(qrRepo.findById(any())).thenAnswer(inv -> qrs.stream()
                    .filter(q -> q.getId().equals(inv.getArgument(0))).findFirst());
            when(payments.applyToInvoice(any(), any(), eq(PaymentMethod.QR), any()))
                    .thenReturn(PaymentRecord.builder().id(77).build());
            this.service = new QrPaymentService(qrRepo, invoices, collections,
                    mock(DonationRepository.class), payments, scope, mock(HistoryRecordService.class));
        }
    }

    @Test
    void uc042QrForSelectedItemsOnlyAndGatewayCodeStoredAtCreation() {
        QrFixture f = new QrFixture();
        var created = f.service.createForInvoice(5, List.of(2));
        assertEquals(50_000L, created.amountVnd());
        assertNotNull(created.gatewayTxCode());
        assertTrue(created.gatewayTxCode().startsWith("QR-"));
        assertEquals(List.of(2), f.qrs.get(0).getFeeCollectionIds());

        assertThrows(InvalidRequestException.class, () -> f.service.createForInvoice(5, List.of(999)));

        // Callback đúng hạn chỉ áp khoản đã chọn (id 2), không áp khoản 1.
        f.service.confirm(created.id(), new QrConfirmRequest(true, LocalDateTime.now(), "GW-1"));
        verify(f.payments).applyToInvoice(any(), eq(List.of(2)), eq(PaymentMethod.QR), eq("GW-1"));
    }

    @Test
    void uc042GatewayCallbackUsesSeparateTokenAuth() {
        QrFixture f = new QrFixture();
        var created = f.service.createForInvoice(5, List.of(1, 2));
        // Chưa cấu hình token: kênh gateway đóng.
        assertThrows(InvalidRequestException.class, () -> f.service.confirmFromGateway(created.id(),
                new QrConfirmRequest(true, LocalDateTime.now(), "GW-1"), "anything"));
        org.mockito.Mockito.clearInvocations(f.scope);
        ReflectionTestUtils.setField(f.service, "callbackToken", "secret-token");
        assertThrows(UnauthenticatedException.class, () -> f.service.confirmFromGateway(created.id(),
                new QrConfirmRequest(true, LocalDateTime.now(), "GW-1"), "wrong"));
        var confirmed = f.service.confirmFromGateway(created.id(),
                new QrConfirmRequest(true, LocalDateTime.now(), "GW-1"), "secret-token");
        assertEquals(QrTransactionStatus.APPLIED, confirmed.status());
        verify(f.scope, never()).requireHouseholdAccess(anyInt());
    }

    // ---------- UC009/UC008: tự kết thúc đợt tạm + chủ hộ khi mất/chuyển đi ----------

    private static class PopulationFixture {
        final Household household = Household.builder().id(1).householdCode("HH01").apartmentNumber("101")
                .ownerName("Head").status(HouseholdStatus.ACTIVE).build();
        final Resident head = Resident.builder().id(50).household(household).fullName("Head Cu")
                .dateOfBirth(LocalDate.of(1980, 1, 1)).isOwner(true).build();
        final Resident member = Resident.builder().id(51).household(household).fullName("Thanh vien")
                .dateOfBirth(LocalDate.of(1990, 1, 1)).isOwner(false).build();
        final List<PopulationChange> changes = new ArrayList<>();
        final PopulationChangeRepository changeRepo = mock(PopulationChangeRepository.class);
        final ResidentRepository residentRepo = mock(ResidentRepository.class);
        final HouseholdRepository householdRepo = mock(HouseholdRepository.class);
        final HistoryRecordService history = mock(HistoryRecordService.class);
        final AtomicInteger ids = new AtomicInteger(100);
        final PopulationChangeService service;

        PopulationFixture() {
            addChange(1, head, ChangeType.MOVE_IN, LocalDate.of(2026, 1, 1), null);
            addChange(2, member, ChangeType.MOVE_IN, LocalDate.of(2026, 1, 1), null);
            when(changeRepo.findAll()).thenAnswer(inv -> List.copyOf(changes));
            when(changeRepo.findAllByHouseholdId(1)).thenAnswer(inv -> changes.stream()
                    .filter(c -> c.getHousehold() != null && c.getHousehold().getId().equals(1)).toList());
            when(changeRepo.findAllByResidentIdOrderByStartDateAscCreatedAtAsc(any())).thenAnswer(inv ->
                    changes.stream().filter(c -> c.getResident().getId().equals(inv.getArgument(0)))
                            .sorted(java.util.Comparator.comparing(PopulationChange::getStartDate))
                            .toList());
            when(changeRepo.findAllByResidentId(any())).thenAnswer(inv -> changes.stream()
                    .filter(c -> c.getResident().getId().equals(inv.getArgument(0))).toList());
            when(changeRepo.save(any())).thenAnswer(inv -> {
                PopulationChange c = inv.getArgument(0);
                if (c.getId() == null) c.setId(ids.incrementAndGet());
                if (!changes.contains(c)) changes.add(c);
                return c;
            });
            when(residentRepo.findById(50)).thenReturn(Optional.of(head));
            when(residentRepo.findById(51)).thenReturn(Optional.of(member));
            when(residentRepo.findAllByHouseholdId(1)).thenReturn(List.of(head, member));
            when(residentRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));
            when(householdRepo.findById(1)).thenReturn(Optional.of(household));
            when(householdRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));
            this.service = new PopulationChangeService(changeRepo, residentRepo, householdRepo, history);
        }

        PopulationChange addChange(int id, Resident resident, ChangeType type, LocalDate start, LocalDate end) {
            PopulationChange c = PopulationChange.builder().id(id).resident(resident).household(household)
                    .changeType(type).startDate(start).endDate(end).isApproved(true)
                    .createdAt(start.atTime(8, 0)).build();
            changes.add(c);
            return c;
        }
    }

    @Test
    void uc009AutoEndsExpiredTemporaryStaysWithoutManualEnd() {
        PopulationFixture f = new PopulationFixture();
        PopulationChange expired = f.addChange(10, f.member, ChangeType.TEMPORARY_RESIDENCE,
                LocalDate.of(2026, 1, 1), LocalDate.of(2026, 2, 1));
        PopulationChange manuallyEnded = f.addChange(11, f.head, ChangeType.TEMPORARY_ABSENCE,
                LocalDate.of(2026, 1, 1), LocalDate.of(2026, 2, 1));
        f.addChange(12, f.head, ChangeType.END_TEMPORARY_ABSENCE, LocalDate.of(2026, 1, 15), null);
        PopulationChange future = f.addChange(13, f.member, ChangeType.TEMPORARY_ABSENCE,
                LocalDate.of(2026, 1, 1), LocalDate.now().plusDays(30));

        var ended = f.service.autoEndExpiredTemporary();
        assertEquals(1, ended.size());
        assertTrue(Boolean.TRUE.equals(expired.getAutoEnded()));
        assertFalse(Boolean.TRUE.equals(manuallyEnded.getAutoEnded()));
        assertFalse(Boolean.TRUE.equals(future.getAutoEnded()));
    }

    @Test
    void uc009HeadDeathWithNewHeadSoleHeadAutoEndAndUnresolvedBlocked() {
        // Chủ hộ mất, chọn chủ hộ mới đủ tuổi trong hộ.
        PopulationFixture f = new PopulationFixture();
        f.service.create(new PopulationChangeRequest(50, 1, ChangeType.DEATH, LocalDate.now(), null,
                "mat", null, null, null, 51, null));
        assertFalse(f.head.getIsOwner());
        assertTrue(f.member.getIsOwner());
        assertEquals(HouseholdStatus.ACTIVE, f.household.getStatus());

        // Chủ hộ duy nhất mất: hộ tự kết thúc cùng ngày hiệu lực.
        PopulationFixture sole = new PopulationFixture();
        when(sole.residentRepo.findAllByHouseholdId(1)).thenReturn(List.of(sole.head));
        sole.service.create(new PopulationChangeRequest(50, 1, ChangeType.DEATH, LocalDate.now(), null,
                "mat", null, null, null, null, null));
        assertEquals(HouseholdStatus.ENDED, sole.household.getStatus());
        assertEquals(LocalDate.now(), sole.household.getEndedDate());

        // Chủ hộ chuyển đi không chọn phương án: bị chặn (giao dịch thật huỷ toàn bộ phần đã lưu;
        // mock không có rollback nên chỉ kiểm trạng thái hộ/chủ hộ không đổi).
        PopulationFixture blocked = new PopulationFixture();
        assertThrows(InvalidRequestException.class, () -> blocked.service.create(
                new PopulationChangeRequest(50, 1, ChangeType.MOVE_OUT, LocalDate.now(), null,
                        "chuyen di", null, null, null, null, null)));
        assertEquals(HouseholdStatus.ACTIVE, blocked.household.getStatus());
        assertTrue(blocked.head.getIsOwner());
    }

    // ---------- UC021: job tự huỷ tài khoản chờ 30 ngày ----------

    @Test
    void uc021StalePendingSelfRegistrationsAutoCancelled() {
        AppUserRepository users = mock(AppUserRepository.class);
        AppUser stale = AppUser.builder().id("u-old").username("oldie").name("Old")
                .status(AccountStatus.PENDING_ACTIVATION).source(AccountSource.SELF_REGISTERED)
                .registrationRequestedAt(LocalDateTime.now().minusDays(31))
                .roles(Set.of(UserRole.USER)).build();
        AppUser recent = AppUser.builder().id("u-new").username("newbie").name("New")
                .status(AccountStatus.PENDING_ACTIVATION).source(AccountSource.SELF_REGISTERED)
                .registrationRequestedAt(LocalDateTime.now().minusDays(1))
                .roles(Set.of(UserRole.USER)).build();
        AppUser adminCreated = AppUser.builder().id("u-adm").username("admuser").name("Adm")
                .status(AccountStatus.PENDING_ACTIVATION).source(AccountSource.ADMIN_CREATED)
                .registrationRequestedAt(LocalDateTime.now().minusDays(40))
                .roles(Set.of(UserRole.USER)).build();
        when(users.findAll()).thenReturn(List.of(stale, recent, adminCreated));
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));
        UserService service = new UserService(users, mock(PasswordEncoder.class),
                mock(ResidentRepository.class), mock(ResidencyService.class),
                mock(HistoryRecordService.class));

        int cancelled = service.autoCancelStalePendingRegistrations();
        assertEquals(1, cancelled);
        assertEquals(AccountStatus.CANCELLED, stale.getStatus());
        assertTrue(stale.getUsername().startsWith("oldie~"));
        assertEquals(AccountStatus.PENDING_ACTIVATION, recent.getStatus());
        assertEquals(AccountStatus.PENDING_ACTIVATION, adminCreated.getStatus());
    }

    // ---------- UC015: hồ sơ cư trú ----------

    @Test
    void uc015ProfileShowsEmptyHouseholdsEndStatesTemporaryStartPagingAndPrint() {
        Apartment apartment = Apartment.builder().id(1).code("CH-1").apartmentNumber("101")
                .floor(1).type("Studio").areaM2(45.0).build();
        Household emptyHousehold = Household.builder().id(10).apartment(apartment).apartmentNumber("101")
                .ownerName("Khong nhan khau").status(HouseholdStatus.ACTIVE)
                .registrationDate(LocalDateTime.of(2026, 1, 1, 8, 0)).build();
        Household endedHousehold = Household.builder().id(11).apartment(apartment).apartmentNumber("101")
                .ownerName("Ho da ket thuc").status(HouseholdStatus.ACTIVE)
                .registrationDate(LocalDateTime.of(2026, 1, 1, 8, 0))
                .endedDate(LocalDate.of(2026, 3, 1)).build();
        Resident tempResident = Resident.builder().id(60).household(endedHousehold).fullName("Tam tru")
                .dateOfBirth(LocalDate.of(1995, 1, 1)).gender(Gender.FEMALE).isOwner(true).build();
        PopulationChange moveIn = PopulationChange.builder().id(1).resident(tempResident)
                .household(endedHousehold).changeType(ChangeType.MOVE_IN)
                .startDate(LocalDate.of(2026, 1, 1)).isApproved(true).build();
        PopulationChange temp = PopulationChange.builder().id(2).resident(tempResident)
                .household(endedHousehold).changeType(ChangeType.TEMPORARY_RESIDENCE)
                .startDate(LocalDate.of(2026, 2, 1)).endDate(LocalDate.of(2026, 12, 31))
                .isApproved(true).build();

        ApartmentRepository apartments = mock(ApartmentRepository.class);
        when(apartments.findAll()).thenReturn(List.of(apartment));
        HouseholdRepository households = mock(HouseholdRepository.class);
        when(households.findAll()).thenReturn(List.of(emptyHousehold, endedHousehold));
        ResidentRepository residents = mock(ResidentRepository.class);
        when(residents.findAllByHouseholdId(10)).thenReturn(List.of());
        when(residents.findAllByHouseholdId(11)).thenReturn(List.of(tempResident));
        PopulationChangeRepository changes = mock(PopulationChangeRepository.class);
        when(changes.findAllByResidentId(60)).thenReturn(List.of(moveIn, temp));
        when(changes.findAllByResidentIdOrderByStartDateAscCreatedAtAsc(any())).thenReturn(List.of(moveIn, temp));
        OwnershipRepository ownerships = mock(OwnershipRepository.class);
        when(ownerships.findAllByApartmentIdOrderByStartDateDesc(any())).thenReturn(List.of());
        HistoryRecordService history = mock(HistoryRecordService.class);
        ResidencyProfileService service = new ResidencyProfileService(apartments, ownerships, households,
                residents, changes, history);

        ResidencyProfile profile = service.build("ALL", null, null, null,
                LocalDate.of(2026, 1, 1), LocalDate.of(2026, 6, 1), "Co quan", "VB-01", true, false);
        var blocks = profile.apartments().get(0).households();
        assertEquals(2, blocks.size());
        assertTrue(blocks.stream().anyMatch(b -> b.householdId() == 10 && b.members().isEmpty()));
        var endedBlock = blocks.stream().filter(b -> b.householdId() == 11).findFirst().orElseThrow();
        assertEquals("ENDED", endedBlock.statusAtEnd());
        assertEquals(LocalDate.of(2026, 2, 1), endedBlock.members().get(0).currentTemporaryStart());

        // Phân trang khối căn hộ: 6 căn -> trang đầu 5 khối, tổng căn hộ vẫn 6.
        List<Apartment> six = new ArrayList<>();
        for (int i = 1; i <= 6; i++) {
            six.add(Apartment.builder().id(i).code("CH-" + i).apartmentNumber("10" + i)
                    .floor(1).type("Studio").areaM2(40.0).build());
        }
        when(apartments.findAll()).thenReturn(six);
        var paged = service.build("ALL", null, null, null,
                LocalDate.of(2026, 1, 1), LocalDate.of(2026, 6, 1), null, null, true, false, 0, 5);
        assertEquals(5, paged.apartments().size());
        assertEquals(6, paged.apartmentCount());

        String printed = new String(service.exportPrint(profile, true), java.nio.charset.StandardCharsets.UTF_8);
        assertTrue(printed.contains("HO SO CU TRU"));
        verify(history).recordAction(eq("ResidencyProfile"), eq(1),
                eq("EXPORT scope=ALL;from=2026-01-01;to=2026-06-01;agency=Co quan;document=VB-01;file=PRINT"));
    }
}
