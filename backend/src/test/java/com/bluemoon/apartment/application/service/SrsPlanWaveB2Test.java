package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ApartmentRequest;
import com.bluemoon.apartment.api.request.ExtendTemporaryResidenceRequest;
import com.bluemoon.apartment.api.request.FeeTypeRequest;
import com.bluemoon.apartment.api.request.OwnershipRequest;
import com.bluemoon.apartment.api.request.VehicleRequest;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.security.SessionService;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.DonationType;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeBatchType;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Invoice;
import com.bluemoon.apartment.domain.entity.Ownership;
import com.bluemoon.apartment.domain.entity.ParkingSlot;
import com.bluemoon.apartment.domain.entity.PaymentRecord;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.QrTransaction;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.entity.UserSession;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.repository.ApartmentRepository;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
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
import com.bluemoon.apartment.domain.repository.UserSessionRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;
import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.InvoiceStatus;
import com.bluemoon.apartment.domain.vocabulary.OwnerType;
import com.bluemoon.apartment.domain.vocabulary.PaymentMethod;
import com.bluemoon.apartment.domain.vocabulary.PaymentStatus;
import com.bluemoon.apartment.domain.vocabulary.QrTransactionStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Đợt B2 lộ trình 54 UC PARTIAL: UC009/012/017/028/035/039/040/046/047/048/060. */
class SrsPlanWaveB2Test {

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    private Household household(int id, String apt, String owner, HouseholdStatus status) {
        return Household.builder().id(id).householdCode("HH" + id).apartmentNumber(apt)
                .ownerName(owner).status(status).build();
    }

    private FeeBatch batch(int id, FeeBatchStatus status) {
        return FeeBatch.builder().id(id).name("Dot " + id).period(YearMonth.of(2026, 12))
                .dueDate(LocalDate.of(2026, 12, 31)).status(status).build();
    }

    private FeeCollection collection(int id, Household household, FeeType type, FeeBatch batch,
                                     double amount, boolean voided) {
        return FeeCollection.builder().id(id).household(household).feeType(type).feeBatch(batch)
                .amount(amount).isPaid(false).voided(voided)
                .snapshotApartmentNumber(household.getApartmentNumber())
                .snapshotHeadName(household.getOwnerName()).build();
    }

    // ---------- UC035 ----------

    @Test
    void uc035ListsHouseholdsInIssuedBatchWithSnapshotFilterAndExcludesVoidedFromTotal() {
        Household h1 = household(1, "101", "Nguyễn Văn An", HouseholdStatus.ACTIVE);
        Household h2 = household(2, "102", "Trần Thị Bình", HouseholdStatus.ENDED);
        FeeType area = FeeType.builder().id(10).name("Phí diện tích").build();
        FeeType vehicle = FeeType.builder().id(11).name("Phí xe").build();
        FeeBatch issued = batch(1, FeeBatchStatus.ISSUED);
        FeeBatch draft = batch(2, FeeBatchStatus.DRAFT);
        List<FeeCollection> collections = List.of(
                collection(1, h1, area, issued, 100_000, false),
                collection(2, h1, vehicle, issued, 50_000, true),
                collection(3, h2, area, issued, 200_000, false));

        FeeBatchRepository batches = mock(FeeBatchRepository.class);
        when(batches.findById(1)).thenReturn(Optional.of(issued));
        when(batches.findById(2)).thenReturn(Optional.of(draft));
        FeeCollectionRepository collectionRepo = mock(FeeCollectionRepository.class);
        when(collectionRepo.findAllByFeeBatchId(1)).thenAnswer(inv -> collections);
        FeeCollectionService service = new FeeCollectionService(collectionRepo,
                mock(HouseholdRepository.class), mock(FeeTypeRepository.class),
                mock(HistoryRecordService.class), batches);

        var all = service.listHouseholdsInBatch(1, null, null);
        assertEquals(2, all.size());
        assertEquals(300_000, all.stream().mapToLong(b -> b.totalDueVnd()).sum());
        var h1Brief = all.stream().filter(b -> b.householdId() == 1).findFirst().orElseThrow();
        assertEquals(100_000, h1Brief.totalDueVnd());
        assertEquals(2, h1Brief.itemCount());
        assertEquals("Nguyễn Văn An", h1Brief.snapshotHeadName());

        assertEquals(1, service.listHouseholdsInBatch(1, "102", null).size());
        assertEquals(1, service.listHouseholdsInBatch(1, null, "nguyen van an").size());
        assertEquals(0, service.listHouseholdsInBatch(1, null, "khong co").size());
        assertThrows(InvalidRequestException.class, () -> service.listHouseholdsInBatch(2, null, null));
    }

    @Test
    void uc035HouseholdDetailSortsByFeeTypeNameKeepsBatchTotalAndMarksReplaced() {
        Household h1 = household(1, "101", "Nguyễn Văn An", HouseholdStatus.ACTIVE);
        FeeType area = FeeType.builder().id(10).name("Phi dien tich").build();
        FeeType vehicle = FeeType.builder().id(11).name("Phi gui xe").build();
        FeeBatch issued = batch(1, FeeBatchStatus.CLOSED);
        issued.setReplacedByBatchId(99);
        List<FeeCollection> collections = List.of(
                collection(1, h1, vehicle, issued, 50_000, false),
                collection(2, h1, area, issued, 100_000, false),
                collection(3, h1, area, issued, 70_000, true));

        FeeBatchRepository batches = mock(FeeBatchRepository.class);
        when(batches.findById(1)).thenReturn(Optional.of(issued));
        FeeCollectionRepository collectionRepo = mock(FeeCollectionRepository.class);
        when(collectionRepo.findAllByFeeBatchId(1)).thenAnswer(inv -> collections);
        FeeCollectionService service = new FeeCollectionService(collectionRepo,
                mock(HouseholdRepository.class), mock(FeeTypeRepository.class),
                mock(HistoryRecordService.class), batches);

        var view = service.listByBatchHousehold(1, 1, null);
        assertEquals(3, view.items().size());
        assertEquals("Phi dien tich", view.items().get(0).feeTypeName());
        assertEquals("Phi gui xe", view.items().get(2).feeTypeName());
        assertEquals(150_000, view.totalDueInBatchVnd());
        assertTrue(view.items().stream().anyMatch(i -> Boolean.TRUE.equals(i.replaced())));

        var filtered = service.listByBatchHousehold(1, 1, 11);
        assertEquals(1, filtered.items().size());
        assertEquals(150_000, filtered.totalDueInBatchVnd());
    }

    // ---------- UC039 ----------

    @Test
    void uc039CandidatesClassifyNoInvoiceOnlyCancelledAndActive() {
        Household h1 = household(1, "101", "Nguyễn Văn An", HouseholdStatus.ACTIVE);
        Household h2 = household(2, "102", "Trần Thị Bình", HouseholdStatus.ACTIVE);
        Household h3 = household(3, "103", "Lê Văn Cẩn", HouseholdStatus.ACTIVE);
        FeeType area = FeeType.builder().id(10).name("Phi dien tich").build();
        FeeBatch issued = batch(1, FeeBatchStatus.ISSUED);
        FeeBatch draft = batch(2, FeeBatchStatus.DRAFT);
        List<FeeCollection> collections = List.of(
                collection(1, h1, area, issued, 100_000, false),
                collection(2, h2, area, issued, 200_000, false),
                collection(3, h3, area, issued, 300_000, false),
                collection(4, h3, area, issued, 10_000, true));
        List<Invoice> invoices = List.of(
                Invoice.builder().id(11).code("HD-11").feeBatch(issued).household(h2)
                        .status(InvoiceStatus.CANCELLED).totalAmount(200_000.0).build(),
                Invoice.builder().id(12).code("HD-12").feeBatch(issued).household(h3)
                        .status(InvoiceStatus.UNPAID).totalAmount(300_000.0).build());

        FeeBatchRepository batches = mock(FeeBatchRepository.class);
        when(batches.findById(1)).thenReturn(Optional.of(issued));
        when(batches.findById(2)).thenReturn(Optional.of(draft));
        FeeCollectionRepository collectionRepo = mock(FeeCollectionRepository.class);
        when(collectionRepo.findAllByFeeBatchId(1)).thenAnswer(inv -> collections);
        InvoiceRepository invoiceRepo = mock(InvoiceRepository.class);
        when(invoiceRepo.findAll()).thenAnswer(inv -> invoices);
        InvoiceService service = new InvoiceService(invoiceRepo, batches, mock(HouseholdRepository.class),
                collectionRepo, mock(PaymentRecordRepository.class), mock(PaymentItemRepository.class),
                mock(QrTransactionRepository.class), mock(AccountScope.class),
                mock(DonationRepository.class));

        var rows = service.listCandidates(1, null, null);
        assertEquals(3, rows.size());
        var byHousehold = rows.stream().collect(java.util.stream.Collectors.toMap(r -> r.householdId(), r -> r));
        assertEquals("NO_INVOICE", byHousehold.get(1).capability());
        assertTrue(byHousehold.get(1).canCreate());
        assertEquals("ONLY_CANCELLED", byHousehold.get(2).capability());
        assertTrue(byHousehold.get(2).canCreate());
        assertEquals("HAS_ACTIVE_INVOICE", byHousehold.get(3).capability());
        assertFalse(byHousehold.get(3).canCreate());
        assertEquals(Integer.valueOf(12), byHousehold.get(3).activeInvoiceId());
        assertEquals(300_000, byHousehold.get(3).totalDueVnd());

        assertEquals(1, service.listCandidates(1, "102", null).size());
        assertEquals(1, service.listCandidates(1, null, "le van").size());
        assertThrows(InvalidRequestException.class, () -> service.listCandidates(2, null, null));
    }

    // ---------- UC040 ----------

    @Test
    void uc040DetailAddsUninvoicedItemsDonationsLatestQrAndCancelledHistoryAdminOnly() {
        Household h1 = household(1, "101", "Nguyễn Văn An", HouseholdStatus.ACTIVE);
        FeeType area = FeeType.builder().id(10).name("Phi dien tich").build();
        FeeBatch batch1 = batch(1, FeeBatchStatus.ISSUED);
        FeeBatch batch2 = FeeBatch.builder().id(2).name("Dot 2").period(YearMonth.of(2026, 11))
                .status(FeeBatchStatus.ISSUED).build();
        Invoice invoice = Invoice.builder().id(5).code("HD-5").feeBatch(batch1).household(h1)
                .status(InvoiceStatus.UNPAID).totalAmount(100_000.0).build();
        List<FeeCollection> collections = List.of(
                collection(1, h1, area, batch1, 100_000, false),
                collection(2, h1, area, batch2, 80_000, false),
                collection(3, h1, area, batch2, 30_000, true));

        DonationCampaign campaign = DonationCampaign.builder().id(7).name("Quy tet")
                .startDate(LocalDate.of(2026, 12, 1)).status(DonationCampaignStatus.OPEN).build();
        Donation donation = Donation.builder().id(21).household(h1).donationCampaign(campaign)
                .amount(500_000.0).registrationStatus(DonationRegistrationStatus.PAID)
                .donationDate(LocalDate.of(2026, 12, 5))
                .createdAt(LocalDateTime.of(2026, 12, 2, 9, 0)).build();
        PaymentRecord effective = PaymentRecord.builder().id(31).donation(donation)
                .method(PaymentMethod.CASH).amountVnd(500_000L).status(PaymentStatus.EFFECTIVE)
                .recordedBy("admin").recordedAt(LocalDateTime.of(2026, 12, 5, 10, 0)).build();
        PaymentRecord cancelled = PaymentRecord.builder().id(32).donation(donation)
                .method(PaymentMethod.CASH).amountVnd(400_000L).status(PaymentStatus.CANCELLED)
                .cancelReason("ghi nham").cancelledBy("admin")
                .cancelledAt(LocalDateTime.of(2026, 12, 6, 10, 0))
                .recordedBy("admin").recordedAt(LocalDateTime.of(2026, 12, 4, 10, 0)).build();
        QrTransaction olderQr = QrTransaction.builder().id(41).donation(donation)
                .status(QrTransactionStatus.FAILED).amountVnd(500_000L).gatewayTxCode("TX-OLD")
                .createdAt(LocalDateTime.of(2026, 12, 3, 9, 0)).build();
        QrTransaction latestQr = QrTransaction.builder().id(42).donation(donation)
                .status(QrTransactionStatus.APPLIED).amountVnd(500_000L).gatewayTxCode("TX-NEW")
                .createdAt(LocalDateTime.of(2026, 12, 5, 9, 0))
                .expiresAt(LocalDateTime.of(2026, 12, 5, 9, 10)).build();

        InvoiceRepository invoiceRepo = mock(InvoiceRepository.class);
        when(invoiceRepo.findById(5)).thenReturn(Optional.of(invoice));
        when(invoiceRepo.existsByFeeBatchIdAndHouseholdIdAndStatusNot(any(), any(), any()))
                .thenAnswer(inv -> inv.getArgument(0).equals(1));
        FeeCollectionRepository collectionRepo = mock(FeeCollectionRepository.class);
        when(collectionRepo.findAllByFeeBatchId(1)).thenAnswer(inv ->
                collections.stream().filter(c -> c.getFeeBatch().getId().equals(1)).toList());
        when(collectionRepo.findAllByHouseholdId(1)).thenAnswer(inv -> collections);
        PaymentRecordRepository paymentRepo = mock(PaymentRecordRepository.class);
        when(paymentRepo.findAllByInvoiceId(5)).thenReturn(List.of());
        when(paymentRepo.findAllByDonationId(21)).thenReturn(List.of(effective, cancelled));
        PaymentItemRepository itemRepo = mock(PaymentItemRepository.class);
        when(itemRepo.findAllByPaymentId(any())).thenReturn(List.of());
        QrTransactionRepository qrRepo = mock(QrTransactionRepository.class);
        when(qrRepo.findAllByDonationId(21)).thenReturn(List.of(olderQr, latestQr));
        DonationRepository donationRepo = mock(DonationRepository.class);
        when(donationRepo.findAllByHouseholdId(1)).thenReturn(List.of(donation));
        AccountScope scope = mock(AccountScope.class);
        when(scope.isAdmin()).thenReturn(false);
        InvoiceService service = new InvoiceService(invoiceRepo, mock(FeeBatchRepository.class),
                mock(HouseholdRepository.class), collectionRepo, paymentRepo, itemRepo, qrRepo, scope,
                donationRepo);

        var detail = service.getById(5);
        assertEquals(1, detail.unpaidNotInvoicedItems().size());
        assertEquals(80_000.0, detail.unpaidNotInvoicedItems().get(0).amount());
        assertEquals(1, detail.householdDonations().size());
        var donationView = detail.householdDonations().get(0);
        assertEquals(QrTransactionStatus.APPLIED, donationView.latestQrStatus());
        assertEquals("TX-NEW", donationView.latestQrGatewayTxCode());
        assertEquals(LocalDateTime.of(2026, 12, 5, 10, 0), donationView.recordedAt());
        assertTrue(detail.cancelledDonationPayments().isEmpty());

        when(scope.isAdmin()).thenReturn(true);
        var adminDetail = service.getById(5);
        assertEquals(1, adminDetail.cancelledDonationPayments().size());
        assertEquals("ghi nham", adminDetail.cancelledDonationPayments().get(0).cancelReason());
    }

    // ---------- UC060 ----------

    @Test
    void uc060CampaignOptionsFilterByTypeAndPeriodAndMarkOpenPastEndAsClosedByTime() {
        DonationType typeA = DonationType.builder().id(10).name("Loai A").build();
        DonationType typeB = DonationType.builder().id(11).name("Loai B").build();
        DonationCampaign openExpired = DonationCampaign.builder().id(1).name("Dot qua han")
                .donationType(typeA).startDate(LocalDate.of(2026, 1, 1))
                .endDate(LocalDate.now().minusDays(1)).status(DonationCampaignStatus.OPEN)
                .createdAt(LocalDateTime.of(2026, 1, 1, 8, 0)).build();
        DonationCampaign openNow = DonationCampaign.builder().id(2).name("Dot dang mo")
                .donationType(typeB).startDate(LocalDate.of(2026, 6, 1))
                .endDate(LocalDate.now().plusDays(10)).status(DonationCampaignStatus.OPEN)
                .createdAt(LocalDateTime.of(2026, 6, 1, 8, 0)).build();
        DonationCampaign draft = DonationCampaign.builder().id(3).name("Dot soan")
                .donationType(typeA).startDate(LocalDate.of(2026, 12, 1))
                .endDate(LocalDate.of(2027, 1, 1)).status(DonationCampaignStatus.DRAFT)
                .createdAt(LocalDateTime.of(2026, 12, 1, 8, 0)).build();

        DonationCampaignRepository campaignRepo = mock(DonationCampaignRepository.class);
        when(campaignRepo.findAll()).thenReturn(List.of(openExpired, openNow, draft));
        StatisticsService service = new StatisticsService(mock(FeeBatchRepository.class),
                mock(FeeCollectionRepository.class), campaignRepo, mock(DonationRepository.class),
                mock(VehicleRepository.class), mock(HistoryRecordService.class));

        var all = service.donationCampaignOptions(null, null, null);
        assertEquals(3, all.size());
        var expired = all.stream().filter(o -> o.campaignId() == 1).findFirst().orElseThrow();
        assertTrue(expired.closedByTime());
        assertEquals("CLOSED", expired.displayStatus());
        assertEquals("Loai A", expired.donationTypeName());

        assertEquals(2, service.donationCampaignOptions(10, null, null).size());
        assertEquals(1, service.donationCampaignOptions(null,
                LocalDate.of(2026, 6, 1), LocalDate.of(2026, 6, 30)).size());
        assertEquals("DRAFT", service.donationCampaignOptions(10, null, null).stream()
                .filter(o -> o.campaignId() == 3).findFirst().orElseThrow().displayStatus());
        assertThrows(InvalidRequestException.class, () -> service.donationCampaignOptions(null,
                LocalDate.of(2026, 6, 2), LocalDate.of(2026, 6, 1)));
    }

    // ---------- UC046/047/048 ----------

    private static class VehicleFixture {
        final List<Vehicle> vehicles = new ArrayList<>();
        final List<ParkingSlot> slots = new ArrayList<>();
        final AtomicInteger ids = new AtomicInteger(100);
        final Household h1 = Household.builder().id(1).householdCode("HH01").apartmentNumber("101")
                .ownerName("Nguyễn Văn An").status(HouseholdStatus.ACTIVE).build();
        final Household h2 = Household.builder().id(2).householdCode("HH02").apartmentNumber("102")
                .ownerName("Trần Thị Bình").status(HouseholdStatus.ACTIVE).build();
        final Household ended = Household.builder().id(3).householdCode("HH03").apartmentNumber("103")
                .ownerName("Lê Văn Cẩn").status(HouseholdStatus.ENDED).build();
        final Resident callerResident = Resident.builder().id(50).household(h1).fullName("Cu dan 1")
                .isOwner(true).build();
        final VehicleService service;

        VehicleFixture() {
            VehicleRepository vehicleRepo = mock(VehicleRepository.class);
            when(vehicleRepo.save(any())).thenAnswer(inv -> {
                Vehicle v = inv.getArgument(0);
                if (v.getId() == null) v.setId(ids.incrementAndGet());
                if (!vehicles.contains(v)) vehicles.add(v);
                return v;
            });
            when(vehicleRepo.findById(any())).thenAnswer(inv -> vehicles.stream()
                    .filter(v -> v.getId().equals(inv.getArgument(0))).findFirst());
            when(vehicleRepo.findAll()).thenAnswer(inv -> List.copyOf(vehicles));
            when(vehicleRepo.existsByLicensePlateAndStatusIn(any(), any())).thenAnswer(inv -> vehicles.stream()
                    .anyMatch(v -> inv.getArgument(0).equals(v.getLicensePlate())
                            && ((java.util.Collection<?>) inv.getArgument(1)).contains(v.getStatus())));
            when(vehicleRepo.findAllByParkingSlotId(any())).thenAnswer(inv -> vehicles.stream()
                    .filter(v -> v.getParkingSlot() != null
                            && v.getParkingSlot().getId().equals(inv.getArgument(0))).toList());
            HouseholdRepository householdRepo = mock(HouseholdRepository.class);
            when(householdRepo.findById(1)).thenReturn(Optional.of(h1));
            when(householdRepo.findById(2)).thenReturn(Optional.of(h2));
            when(householdRepo.findById(3)).thenReturn(Optional.of(ended));
            ParkingSlotRepository slotRepo = mock(ParkingSlotRepository.class);
            when(slotRepo.findById(any())).thenAnswer(inv -> slots.stream()
                    .filter(s -> s.getId().equals(inv.getArgument(0))).findFirst());
            when(slotRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));
            AppUserRepository users = mock(AppUserRepository.class);
            when(users.findByUsername("res1")).thenReturn(Optional.of(
                    AppUser.builder().username("res1").resident(callerResident).build()));
            ResidencyService residency = mock(ResidencyService.class);
            when(residency.isResiding(any())).thenReturn(true);
            this.service = new VehicleService(vehicleRepo, householdRepo, slotRepo,
                    mock(FeeCollectionRepository.class), users, residency,
                    mock(HistoryRecordService.class));
        }

        Vehicle addVehicle(int id, Household household, String plate, VehicleStatus status) {
            Vehicle vehicle = Vehicle.builder().id(id).household(household).licensePlate(plate)
                    .type(VehicleType.CAR).registeredDate(LocalDate.of(2026, 1, 1))
                    .status(status).statusChangedAt(LocalDateTime.of(2026, 2, 1, 9, 0)).build();
            vehicles.add(vehicle);
            return vehicle;
        }
    }

    private void asResident() {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("res1", "n/a", List.of()));
    }

    private void asAdmin() {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("admin", "n/a",
                        List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
    }

    @Test
    void uc046SearchFiltersByHouseholdAndPlateKeywordAndValidatesKeyword() {
        VehicleFixture f = new VehicleFixture();
        f.addVehicle(1, f.h1, "29A-11111", VehicleStatus.SENDING);
        f.addVehicle(2, f.h2, "30B-22222", VehicleStatus.SENDING);
        f.addVehicle(3, f.ended, "29A-33333", VehicleStatus.STOPPED);

        var byApartment = f.service.search(null, null, null, "10", null);
        assertEquals(3, byApartment.size());
        assertEquals(1, f.service.search(null, null, null, "101", null).size());
        var byHead = f.service.search(null, null, null, null, "nguyen van");
        assertEquals(1, byHead.size());
        assertEquals("101", byHead.get(0).apartmentNumber());
        assertNotNull(byHead.get(0).statusChangedAt());
        var byEndedHousehold = f.service.search(VehicleStatus.STOPPED, null, null, "103", null);
        assertEquals(1, byEndedHousehold.size());
        assertEquals(Boolean.TRUE, byEndedHousehold.get(0).householdEnded());

        var byPlate = f.service.search(null, null, "29a-111", null, null);
        assertEquals(1, byPlate.size());
        assertEquals(3, f.service.search(null, null, "---", null, null).size());
        assertThrows(InvalidRequestException.class,
                () -> f.service.search(null, null, "29A@111", null, null));
        assertThrows(InvalidRequestException.class,
                () -> f.service.search(null, null, "ABCDEFGHIJKLMNOP", null, null));
    }

    @Test
    void uc046ResidentSeesOnlyOwnHouseholdVehiclesAndDetailIsScoped() {
        VehicleFixture f = new VehicleFixture();
        Vehicle mine = f.addVehicle(1, f.h1, "29A-11111", VehicleStatus.SENDING);
        f.addVehicle(2, f.h2, "30B-22222", VehicleStatus.SENDING);
        asResident();

        var mineList = f.service.searchMine(null, null, null);
        assertEquals(1, mineList.size());
        assertEquals("29A11111", mineList.stream().findFirst().orElseThrow().licensePlate()
                .replace("-", ""));
        assertEquals(mine.getId(), f.service.getById(1).id());
        assertThrows(InvalidRequestException.class, () -> f.service.getById(2));

        asAdmin();
        assertEquals(2, f.service.getById(2).id());
    }

    @Test
    void uc047CreateAssignsOptionalFreeSlotAndRejectsOccupiedOrStoppedSlot() {
        VehicleFixture f = new VehicleFixture();
        ParkingSlot free = ParkingSlot.builder().id(10).code("A1").stopped(false).build();
        ParkingSlot stopped = ParkingSlot.builder().id(11).code("A2").stopped(true).build();
        f.slots.add(free);
        f.slots.add(stopped);

        var created = f.service.create(new VehicleRequest(1, "29A-90001", VehicleType.CAR,
                LocalDate.now(), 10, null));
        assertEquals(Integer.valueOf(10), created.parkingSlotId());
        assertEquals("A1", created.parkingSlotCode());
        assertTrue(free.getEverAssigned());

        assertThrows(InvalidRequestException.class, () -> f.service.create(
                new VehicleRequest(2, "29A-90002", VehicleType.CAR, LocalDate.now(), 10, null)));
        assertThrows(InvalidRequestException.class, () -> f.service.create(
                new VehicleRequest(2, "29A-90003", VehicleType.CAR, LocalDate.now(), 11, null)));
        var noSlot = f.service.create(new VehicleRequest(2, "29A-90004", VehicleType.CAR,
                LocalDate.now(), null, null));
        assertNull(noSlot.parkingSlotId());
    }

    @Test
    void uc047AndUc048HistoricalPlateWarnsUntilConfirmed() {
        VehicleFixture f = new VehicleFixture();
        f.addVehicle(1, f.h2, "29A-77777", VehicleStatus.STOPPED);
        f.addVehicle(3, f.h2, "29A-66666", VehicleStatus.CANCELLED);
        Vehicle current = f.addVehicle(2, f.h1, "29A-88888", VehicleStatus.SENDING);

        var createError = assertThrows(InvalidRequestException.class, () -> f.service.create(
                new VehicleRequest(1, "29a 77777", VehicleType.CAR, LocalDate.now(), null, null)));
        assertTrue(createError.getMessage().contains("PLATE_HISTORY_WARNING"));
        var created = f.service.create(new VehicleRequest(1, "29a 77777", VehicleType.CAR,
                LocalDate.now(), null, true));
        assertEquals("29a 77777", created.licensePlate()); // BR-NV05-02: lưu dạng thô

        var updateError = assertThrows(InvalidRequestException.class, () -> f.service.update(2,
                new VehicleRequest(1, "29A66666", VehicleType.CAR, LocalDate.now(), null, null)));
        assertTrue(updateError.getMessage().contains("PLATE_HISTORY_WARNING"));
        assertEquals("29A-88888", current.getLicensePlate());
        f.service.update(2, new VehicleRequest(1, "29A66666", VehicleType.MOTORBIKE,
                LocalDate.now(), null, true));
        assertEquals("29A66666", current.getLicensePlate());
    }

    // ---------- UC028 ----------

    @Test
    void uc028BlocksCalculationChangeWhenUsedInBatchExceptDraftCancelledAndDoubleStop() {
        FeeType feeType = FeeType.builder().id(10).name("Phi dien tich").active(true)
                .calculationType(FeeCalculationType.PER_AREA).build();
        FeeTypeRepository feeTypeRepo = mock(FeeTypeRepository.class);
        when(feeTypeRepo.findById(10)).thenReturn(Optional.of(feeType));
        when(feeTypeRepo.findByNameIgnoreCaseAndActiveTrue(any())).thenReturn(Optional.empty());
        when(feeTypeRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));
        FeeBatchTypeRepository batchTypeRepo = mock(FeeBatchTypeRepository.class);
        FeeBatch draftBatch = batch(1, FeeBatchStatus.DRAFT);
        FeeBatch cancelledBatch = batch(2, FeeBatchStatus.DRAFT_CANCELLED);
        when(batchTypeRepo.findAllByFeeTypeId(10)).thenReturn(List.of(
                FeeBatchType.builder().id(100).feeBatch(cancelledBatch).feeType(feeType).build()));
        FeeTypeService service = new FeeTypeService(feeTypeRepo, mock(FeeCollectionRepository.class),
                mock(HistoryRecordService.class), batchTypeRepo);

        service.update(10, new FeeTypeRequest("Phi dien tich", "mo ta",
                FeeCalculationType.PER_VEHICLE));
        assertEquals(FeeCalculationType.PER_VEHICLE, feeType.getCalculationType());

        when(batchTypeRepo.findAllByFeeTypeId(10)).thenReturn(List.of(
                FeeBatchType.builder().id(101).feeBatch(draftBatch).feeType(feeType).build()));
        assertThrows(InvalidRequestException.class, () -> service.update(10,
                new FeeTypeRequest("Phi dien tich", "mo ta", FeeCalculationType.PER_AREA)));

        service.stopApplying(10);
        assertFalse(feeType.getActive());
        assertThrows(InvalidRequestException.class, () -> service.stopApplying(10));
    }

    // ---------- UC012 ----------

    @Test
    void uc012CreatesApartmentWithInitialCoOwnersAtomicallyAndRejectsDuplicateRows() {
        List<Apartment> apartments = new ArrayList<>();
        List<Ownership> ownerships = new ArrayList<>();
        AtomicInteger ids = new AtomicInteger(100);
        ApartmentRepository apartmentRepo = mock(ApartmentRepository.class);
        when(apartmentRepo.existsByApartmentNumberIgnoreCase(any())).thenReturn(false);
        when(apartmentRepo.findAll()).thenAnswer(inv -> List.copyOf(apartments));
        when(apartmentRepo.save(any())).thenAnswer(inv -> {
            Apartment a = inv.getArgument(0);
            if (a.getId() == null) a.setId(ids.incrementAndGet());
            apartments.add(a);
            return a;
        });
        OwnershipRepository ownershipRepo = mock(OwnershipRepository.class);
        when(ownershipRepo.save(any())).thenAnswer(inv -> {
            Ownership o = inv.getArgument(0);
            if (o.getId() == null) o.setId(ids.incrementAndGet());
            ownerships.add(o);
            return o;
        });
        when(ownershipRepo.findAllByApartmentIdOrderByStartDateDesc(any())).thenAnswer(inv -> ownerships.stream()
                .filter(o -> o.getApartment() != null && o.getApartment().getId().equals(inv.getArgument(0)))
                .toList());
        when(ownershipRepo.findAllByApartmentIdAndEndDateIsNull(any())).thenAnswer(inv -> ownerships.stream()
                .filter(o -> o.getApartment() != null && o.getApartment().getId().equals(inv.getArgument(0))
                        && o.getEndDate() == null).toList());
        HouseholdRepository householdRepo = mock(HouseholdRepository.class);
        when(householdRepo.findAllByApartmentId(any())).thenReturn(List.of());
        ApartmentService service = new ApartmentService(apartmentRepo, ownershipRepo, householdRepo);

        LocalDate start = LocalDate.of(2026, 1, 1);
        var created = service.create(new ApartmentRequest("B-201", 2, "Studio", 45.0,
                List.of(new OwnershipRequest(OwnerType.INDIVIDUAL, "Nguyen Van A", null, null, start),
                        new OwnershipRequest(OwnerType.ORGANIZATION, "Cong ty B", null, null, start)),
                start));
        assertEquals(2, created.activeOwners().size());
        assertEquals(2, ownerships.size());
        assertTrue(ownerships.stream().allMatch(o -> o.getApartment().getId().equals(created.id())));

        assertThrows(InvalidRequestException.class, () -> service.create(new ApartmentRequest("B-202", 2,
                "Studio", 45.0, List.of(), start)));
        int apartmentCount = apartments.size();
        assertThrows(InvalidRequestException.class, () -> service.create(new ApartmentRequest("B-203", 2,
                "Studio", 45.0, List.of(
                        new OwnershipRequest(OwnerType.INDIVIDUAL, "Nguyen Van A", null, null, start),
                        new OwnershipRequest(OwnerType.INDIVIDUAL, "nguyen van a", null, null, start)),
                start)));
        assertEquals(apartmentCount, apartments.size());
    }

    // ---------- UC009 ----------

    @Test
    void uc009ExtendsTemporaryResidenceOnlyWithin15DayWindow() {
        Household h1 = household(1, "101", "Nguyễn Văn An", HouseholdStatus.ACTIVE);
        Resident resident = Resident.builder().id(50).household(h1).fullName("Tam tru").build();
        LocalDate today = LocalDate.now();
        PopulationChange open = PopulationChange.builder().id(1).resident(resident).household(h1)
                .changeType(ChangeType.TEMPORARY_RESIDENCE).startDate(today.minusDays(30))
                .endDate(today.plusDays(10)).createdAt(today.minusDays(30).atTime(8, 0)).build();
        List<PopulationChange> changes = new ArrayList<>(List.of(open));

        PopulationChangeRepository changeRepo = mock(PopulationChangeRepository.class);
        when(changeRepo.findAllByHouseholdId(1)).thenAnswer(inv -> changes);
        when(changeRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));
        ResidentRepository residentRepo = mock(ResidentRepository.class);
        when(residentRepo.findById(50)).thenReturn(Optional.of(resident));
        PopulationChangeService service = new PopulationChangeService(changeRepo, residentRepo,
                mock(HouseholdRepository.class), mock(HistoryRecordService.class));

        var extended = service.extendTemporaryResidence(
                new ExtendTemporaryResidenceRequest(50, null, today.plusDays(40)));
        assertEquals(today.plusDays(40), extended.endDate());
        assertEquals(1, changes.size());

        assertThrows(InvalidRequestException.class, () -> service.extendTemporaryResidence(
                new ExtendTemporaryResidenceRequest(50, null, today.plusDays(40))));
        assertThrows(InvalidRequestException.class, () -> service.extendTemporaryResidence(
                new ExtendTemporaryResidenceRequest(50, null, today.plusDays(40).plusYears(2))));
        open.setEndDate(today.plusDays(20));
        assertThrows(InvalidRequestException.class, () -> service.extendTemporaryResidence(
                new ExtendTemporaryResidenceRequest(50, null, today.plusDays(50))));
    }

    // ---------- UC017 ----------

    @Test
    void uc017ExpiredIdleAndMaxLifetimeMarkEndReasonAndLogoutRevokesCurrentOnly() {
        Map<String, UserSession> store = new HashMap<>();
        UserSessionRepository repo = mock(UserSessionRepository.class);
        when(repo.save(any())).thenAnswer(inv -> {
            UserSession s = inv.getArgument(0);
            store.put(s.getId(), s);
            return s;
        });
        when(repo.findByIdAndUsername(any(), any())).thenAnswer(inv -> Optional.ofNullable(store.get(inv.getArgument(0)))
                .filter(s -> s.getUsername().equals(inv.getArgument(1))));
        when(repo.findAllByUsernameAndRevokedAtIsNull(any())).thenAnswer(inv -> store.values().stream()
                .filter(s -> s.getUsername().equals(inv.getArgument(0)) && s.getRevokedAt() == null).toList());
        SessionService service = new SessionService(repo);

        LocalDateTime now = LocalDateTime.now();
        String idleId = "idle-1";
        store.put(idleId, UserSession.builder().id(idleId).username("alice")
                .openedAt(now.minusMinutes(10)).lastSeenAt(now.minusMinutes(31)).build());
        assertFalse(service.isValid(idleId, "alice"));
        assertEquals("EXPIRED_IDLE", store.get(idleId).getEndReason());
        assertNotNull(store.get(idleId).getRevokedAt());

        String maxId = "max-1";
        store.put(maxId, UserSession.builder().id(maxId).username("alice")
                .openedAt(now.minusHours(13)).lastSeenAt(now.minusMinutes(5)).build());
        assertFalse(service.isValid(maxId, "alice"));
        assertEquals("EXPIRED_MAX_LIFETIME", store.get(maxId).getEndReason());

        String deviceId = service.open("alice", "Mozilla/5.0");
        assertEquals("Mozilla/5.0", store.get(deviceId).getDeviceInfo());
        String otherId = service.open("alice", "Phone");
        service.revoke("alice", deviceId);
        assertEquals("LOGOUT", store.get(deviceId).getEndReason());
        assertNull(store.get(otherId).getRevokedAt());
        assertTrue(service.isValid(otherId, "alice"));

        service.revokeAll("alice");
        assertEquals("REVOKED", store.get(otherId).getEndReason());
    }
}
