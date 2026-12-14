package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.Complaint;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.DonationType;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeBatchType;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Notification;
import com.bluemoon.apartment.domain.entity.ParkingSlot;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.repository.ComplaintRepository;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.DonationTypeRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchHouseholdAmountRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchTypeRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.FeeTypeRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.NotificationRecipientRepository;
import com.bluemoon.apartment.domain.repository.NotificationRepository;
import com.bluemoon.apartment.domain.repository.ParkingSlotRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.ComplaintStatus;
import com.bluemoon.apartment.domain.vocabulary.ComplaintType;
import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.NotificationAudience;
import com.bluemoon.apartment.domain.vocabulary.VehicleStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Đợt B1: tra cứu thuần đọc UC026/029/032/036/050/051/055/057/061. */
class SrsPlanWaveB1ReadTest {

    private Household household(int id, String apt, HouseholdStatus status, String owner) {
        return Household.builder().id(id).householdCode("HH" + id).apartmentNumber(apt)
                .ownerName(owner).status(status).build();
    }

    // ---------- UC026 ----------

    @Test
    void uc026FeeTypeSearchSortsAndDetailListsBatchesDesc() {
        FeeType t1 = FeeType.builder().id(1).name("Phi dich vu").calculationType(FeeCalculationType.PER_AREA)
                .active(true).createdAt(LocalDateTime.of(2026, 1, 2, 8, 0))
                .updatedAt(LocalDateTime.of(2026, 3, 2, 8, 0)).build();
        FeeType t2 = FeeType.builder().id(2).name("Phi xe").calculationType(FeeCalculationType.PER_VEHICLE)
                .active(false).createdAt(LocalDateTime.of(2026, 1, 1, 8, 0)).build();
        FeeType t3 = FeeType.builder().id(3).name("phi khac").calculationType(FeeCalculationType.PER_AREA)
                .active(true).createdAt(LocalDateTime.of(2026, 1, 3, 8, 0)).build();
        FeeTypeRepository feeTypes = mock(FeeTypeRepository.class);
        when(feeTypes.findAll()).thenReturn(List.of(t2, t3, t1));
        when(feeTypes.findById(1)).thenReturn(Optional.of(t1));
        FeeBatchTypeRepository batchTypes = mock(FeeBatchTypeRepository.class);
        FeeBatch nov = FeeBatch.builder().id(21).period(YearMonth.of(2026, 11))
                .status(FeeBatchStatus.ISSUED).dueDate(LocalDate.of(2026, 11, 20))
                .createdAt(LocalDateTime.of(2026, 11, 1, 8, 0)).build();
        FeeBatch dec = FeeBatch.builder().id(22).period(YearMonth.of(2026, 12))
                .status(FeeBatchStatus.DRAFT).dueDate(LocalDate.of(2026, 12, 20))
                .createdAt(LocalDateTime.of(2026, 12, 1, 8, 0)).build();
        when(batchTypes.findAllByFeeTypeId(1)).thenReturn(List.of(
                FeeBatchType.builder().id(31).feeBatch(nov).feeType(t1).build(),
                FeeBatchType.builder().id(32).feeBatch(dec).feeType(t1).build()));
        FeeTypeService service = new FeeTypeService(feeTypes, mock(FeeCollectionRepository.class),
                mock(HistoryRecordService.class), batchTypes);

        var all = service.search("phi", null, null, PageRequest.of(0, 5));
        assertEquals(List.of(1, 3, 2), all.getContent().stream().map(r -> r.id()).toList());
        assertEquals(LocalDateTime.of(2026, 3, 2, 8, 0), all.getContent().get(0).updatedAt());
        var activeArea = service.search(null, FeeCalculationType.PER_AREA, true, PageRequest.of(0, 5));
        assertEquals(List.of(1, 3), activeArea.getContent().stream().map(r -> r.id()).toList());
        assertThrows(InvalidRequestException.class,
                () -> service.search(null, null, null, PageRequest.of(0, 7)));

        var detail = service.getDetail(1);
        assertEquals(List.of(22, 21), detail.batches().stream().map(b -> b.id()).toList());
        assertEquals(YearMonth.of(2026, 12), detail.batches().get(0).period());
    }

    // ---------- UC029 ----------

    @Test
    void uc029DonationTypeSearchSortsAndDetailListsCampaignsDesc() {
        DonationType d1 = DonationType.builder().id(1).name("Ung ho quy").active(true)
                .createdAt(LocalDateTime.of(2026, 1, 2, 8, 0))
                .updatedAt(LocalDateTime.of(2026, 3, 2, 8, 0)).build();
        DonationType d2 = DonationType.builder().id(2).name("Tu thien khac").active(false)
                .createdAt(LocalDateTime.of(2026, 1, 1, 8, 0)).build();
        DonationTypeRepository types = mock(DonationTypeRepository.class);
        when(types.findAll()).thenReturn(List.of(d2, d1));
        when(types.findById(1)).thenReturn(Optional.of(d1));
        DonationCampaignRepository campaigns = mock(DonationCampaignRepository.class);
        DonationCampaign may = DonationCampaign.builder().id(11).name("Dot thang 5")
                .startDate(LocalDate.of(2026, 5, 1)).status(DonationCampaignStatus.OPEN).build();
        DonationCampaign june = DonationCampaign.builder().id(12).name("Dot thang 6")
                .startDate(LocalDate.of(2026, 6, 1)).status(DonationCampaignStatus.DRAFT).build();
        when(campaigns.findAllByDonationTypeId(1)).thenReturn(List.of(may, june));
        DonationTypeService service = new DonationTypeService(types, campaigns);

        var found = service.search("ung", null);
        assertEquals(1, found.size());
        assertEquals(LocalDateTime.of(2026, 3, 2, 8, 0), found.get(0).updatedAt());
        var detail = service.getDetail(1);
        assertEquals(List.of(12, 11), detail.campaigns().stream().map(c -> c.id()).toList());
        assertEquals("Dot thang 6", detail.campaigns().get(0).name());
    }

    // ---------- UC032 ----------

    @Test
    void uc032FeeBatchListFiltersPeriodStatusAndDueRangeAndMarksDraftTotals() {
        FeeBatch draft = FeeBatch.builder().id(1).name("Nhap thang 12").period(YearMonth.of(2026, 12))
                .status(FeeBatchStatus.DRAFT).dueDate(LocalDate.of(2026, 12, 20))
                .createdAt(LocalDateTime.of(2026, 12, 1, 8, 0)).build();
        FeeBatch issuedNov = FeeBatch.builder().id(2).name("Phat hanh thang 11").period(YearMonth.of(2026, 11))
                .status(FeeBatchStatus.ISSUED).dueDate(LocalDate.of(2026, 11, 20))
                .createdAt(LocalDateTime.of(2026, 11, 1, 8, 0)).build();
        FeeBatch issuedDec = FeeBatch.builder().id(3).name("Phat hanh thang 12").period(YearMonth.of(2026, 12))
                .status(FeeBatchStatus.ISSUED).dueDate(LocalDate.of(2026, 12, 25)).replacesBatchId(2)
                .createdAt(LocalDateTime.of(2026, 12, 2, 8, 0)).build();
        FeeBatchRepository batches = mock(FeeBatchRepository.class);
        when(batches.findAll()).thenReturn(List.of(draft, issuedNov, issuedDec));
        when(batches.findById(2)).thenReturn(Optional.of(issuedNov));
        FeeBatchService service = new FeeBatchService(batches, mock(FeeBatchTypeRepository.class),
                mock(FeeBatchHouseholdAmountRepository.class), mock(FeeTypeRepository.class),
                mock(FeeCollectionRepository.class), mock(HouseholdRepository.class),
                mock(ResidentRepository.class), mock(VehicleRepository.class));

        var dec = service.listFiltered("12/2026", null, null, null);
        assertEquals(List.of(3, 1), dec.stream().map(b -> b.id()).toList());
        assertTrue(dec.get(0).totalsAvailable());
        assertEquals("Phat hanh thang 11", dec.get(0).replacesBatchName());
        assertFalse(dec.get(1).totalsAvailable());
        var drafts = service.listFiltered(null, FeeBatchStatus.DRAFT, null, null);
        assertEquals(List.of(1), drafts.stream().map(b -> b.id()).toList());
        var dueWindow = service.listFiltered(null, null,
                LocalDate.of(2026, 12, 21), LocalDate.of(2026, 12, 31));
        assertEquals(List.of(3), dueWindow.stream().map(b -> b.id()).toList());
        assertThrows(InvalidRequestException.class, () -> service.listFiltered(
                null, null, LocalDate.of(2026, 12, 31), LocalDate.of(2026, 12, 1)));
        assertThrows(InvalidRequestException.class,
                () -> service.listFiltered("2026-13", null, null, null));
    }

    // ---------- UC036 ----------

    @Test
    void uc036DonationCampaignSearchTreatsExpiredOpenAsClosedAndValidatesRange() {
        DonationType type1 = DonationType.builder().id(1).name("Loai mot").build();
        DonationType type2 = DonationType.builder().id(2).name("Loai hai").build();
        LocalDate today = LocalDate.now();
        DonationCampaign expiredOpen = DonationCampaign.builder().id(1).name("Quy A")
                .donationType(type1).status(DonationCampaignStatus.OPEN)
                .startDate(today.minusDays(10)).endDate(today.minusDays(1)).build();
        DonationCampaign draft = DonationCampaign.builder().id(2).name("Quy B")
                .donationType(type1).status(DonationCampaignStatus.DRAFT)
                .startDate(today.minusDays(1)).endDate(today.plusDays(5)).build();
        DonationCampaign open = DonationCampaign.builder().id(3).name("Quy C")
                .donationType(type2).status(DonationCampaignStatus.OPEN)
                .startDate(today.minusDays(5)).endDate(today.plusDays(5)).build();
        DonationCampaignRepository campaigns = mock(DonationCampaignRepository.class);
        when(campaigns.findAll()).thenReturn(List.of(draft, open, expiredOpen));
        DonationCampaignService service = new DonationCampaignService(campaigns,
                mock(DonationRepository.class), mock(DonationTypeRepository.class),
                mock(HistoryRecordService.class));

        var closed = service.searchCampaigns("quy", null, "CLOSED", null, null, PageRequest.of(0, 5));
        assertEquals(1, closed.getTotalElements());
        assertTrue(closed.getContent().get(0).closedByTime());
        assertEquals("CLOSED", closed.getContent().get(0).displayStatus());
        assertEquals("Loai mot", closed.getContent().get(0).donationTypeName());

        var byType = service.searchCampaigns(null, 2, null, null, null, PageRequest.of(0, 5));
        assertEquals(List.of(3), byType.getContent().stream().map(c -> c.id()).toList());
        var byStart = service.searchCampaigns(null, null, null,
                today.minusDays(3), today, PageRequest.of(0, 5));
        assertEquals(List.of(2), byStart.getContent().stream().map(c -> c.id()).toList());

        assertThrows(InvalidRequestException.class, () -> service.searchCampaigns(
                null, null, null, today, today.minusDays(1), PageRequest.of(0, 5)));
        assertThrows(InvalidRequestException.class, () -> service.searchCampaigns(
                null, null, "FOO", null, null, PageRequest.of(0, 5)));
        assertThrows(InvalidRequestException.class, () -> service.searchCampaigns(
                null, null, null, null, null, PageRequest.of(0, 7)));
    }

    // ---------- UC050 ----------

    @Test
    void uc050ParkingSlotListFiltersByCodeAndFreeAndViewShowsVehicleHousehold() {
        ParkingSlot s1 = ParkingSlot.builder().id(1).code("A01").stopped(false).build();
        ParkingSlot s2 = ParkingSlot.builder().id(2).code("A02").stopped(false).build();
        ParkingSlot s3 = ParkingSlot.builder().id(3).code("A03").stopped(true).build();
        Household endedHousehold = household(7, "102", HouseholdStatus.ENDED, "Tran B");
        Vehicle sending = Vehicle.builder().id(9).household(endedHousehold).licensePlate("29A-12345")
                .type(VehicleType.MOTORBIKE).status(VehicleStatus.SENDING).parkingSlot(s2).build();
        ParkingSlotRepository slots = mock(ParkingSlotRepository.class);
        when(slots.findAll()).thenReturn(List.of(s3, s2, s1));
        when(slots.findById(2)).thenReturn(Optional.of(s2));
        when(slots.findById(3)).thenReturn(Optional.of(s3));
        VehicleRepository vehicles = mock(VehicleRepository.class);
        when(vehicles.findAllByParkingSlotId(any()))
                .thenAnswer(inv -> inv.getArgument(0).equals(2) ? List.of(sending) : List.of());
        ParkingSlotService service = new ParkingSlotService(slots, vehicles);

        var all = service.list("a0", null);
        assertEquals(List.of("A01", "A02", "A03"), all.stream().map(s -> s.code()).toList());
        assertEquals("EMPTY", all.get(0).occupancyStatus());
        assertEquals("OCCUPIED", all.get(1).occupancyStatus());
        assertEquals("STOPPED", all.get(2).occupancyStatus());
        assertEquals("29A-12345", all.get(1).currentVehiclePlate());

        var free = service.list(null, true);
        assertEquals(List.of("A01"), free.stream().map(s -> s.code()).toList());

        var view = service.vehicleBySlotView(2);
        assertEquals("29A-12345", view.vehicle().licensePlate());
        assertEquals("102", view.vehicle().apartmentNumber());
        assertEquals(Boolean.TRUE, view.vehicle().householdEnded());
        var stoppedView = service.vehicleBySlotView(3);
        assertNull(stoppedView.vehicle());
        assertEquals("STOPPED", stoppedView.slot().occupancyStatus());
    }

    // ---------- UC055 ----------

    @Test
    void uc055ComplaintAdminFiltersByTitleTimeApartmentAndHead() {
        Household h101 = household(1, "101", HouseholdStatus.ACTIVE, "Nguyen A");
        Household h102 = household(2, "102", HouseholdStatus.ACTIVE, "Tran B");
        Complaint c1 = Complaint.builder().id(1).household(h101).type(ComplaintType.COMPLAINT)
                .title("Nuoc cham").content("x").status(ComplaintStatus.NOT_RECEIVED)
                .submittedAt(LocalDateTime.of(2026, 12, 1, 10, 0)).build();
        Complaint c2 = Complaint.builder().id(2).household(h102).type(ComplaintType.SUGGESTION)
                .title("Ve sinh khu vuc").content("y").status(ComplaintStatus.RECEIVED)
                .submittedAt(LocalDateTime.of(2026, 12, 10, 10, 0)).build();
        ComplaintRepository repo = mock(ComplaintRepository.class);
        when(repo.findAllByOrderBySubmittedAtDesc()).thenReturn(List.of(c2, c1));
        ComplaintService service = new ComplaintService(repo, mock(AccountScope.class),
                mock(HistoryRecordService.class));

        var byTitle = service.listForAdmin(null, null, "nuoc",
                LocalDateTime.of(2026, 11, 1, 0, 0), LocalDateTime.of(2026, 12, 31, 0, 0), null, null);
        assertEquals(List.of(1), byTitle.stream().map(c -> c.id()).toList());
        var byApartment = service.listForAdmin(null, null, null, null, null, "101", null);
        assertEquals(List.of(1), byApartment.stream().map(c -> c.id()).toList());
        var byHead = service.listForAdmin(null, null, null, null, null, null, "tran");
        assertEquals(List.of(2), byHead.stream().map(c -> c.id()).toList());
        assertThrows(InvalidRequestException.class, () -> service.listForAdmin(null, null, null,
                LocalDateTime.of(2026, 12, 31, 0, 0), LocalDateTime.of(2026, 12, 1, 0, 0), null, null));
    }

    // ---------- UC051 ----------

    @Test
    void uc051NotificationAdminFiltersByTitleAndSentRange() {
        Notification n1 = Notification.builder().id(1).title("Thong bao A").content("x")
                .audience(NotificationAudience.ALL).active(true)
                .sentAt(LocalDateTime.of(2026, 12, 1, 9, 0)).build();
        Notification n2 = Notification.builder().id(2).title("Thong bao B").content("y")
                .household(household(5, "105", HouseholdStatus.ACTIVE, "Chu Ho"))
                .audience(NotificationAudience.HOUSEHOLD).active(false)
                .sentAt(LocalDateTime.of(2026, 12, 11, 9, 0)).build();
        NotificationRepository repo = mock(NotificationRepository.class);
        when(repo.findAllByOrderBySentAtDesc()).thenReturn(List.of(n2, n1));
        NotificationService service = new NotificationService(repo,
                mock(NotificationRecipientRepository.class), mock(HouseholdRepository.class),
                mock(FeeBatchRepository.class), mock(com.bluemoon.apartment.domain.repository.AppUserRepository.class),
                mock(AccountScope.class), mock(HistoryRecordService.class));

        var byTitle = service.listForAdmin(null, null, "thong bao a", null, null);
        assertEquals(List.of(1), byTitle.stream().map(n -> n.id()).toList());
        var byRange = service.listForAdmin(null, null, null,
                LocalDateTime.of(2026, 12, 5, 0, 0), LocalDateTime.of(2026, 12, 31, 0, 0));
        assertEquals(List.of(2), byRange.stream().map(n -> n.id()).toList());
        var byHousehold = service.listForAdmin(null, null, null, null, null, 5);
        assertEquals(List.of(2), byHousehold.stream().map(n -> n.id()).toList());
        assertThrows(InvalidRequestException.class, () -> service.listForAdmin(null, null, null,
                LocalDateTime.of(2026, 12, 31, 0, 0), LocalDateTime.of(2026, 12, 1, 0, 0)));
    }

    // ---------- UC057 ----------

    @Test
    void uc057HouseholdQueryValidatesStatusFiltersSnapshotAndShowsVoidedInDetailOnly() {
        FeeBatch batch = FeeBatch.builder().id(1).name("Dot 12/2026").period(YearMonth.of(2026, 12))
                .dueDate(LocalDate.of(2026, 12, 10)).status(FeeBatchStatus.ISSUED).build();
        FeeType area = FeeType.builder().id(10).name("Phi dien tich").build();
        FeeType vehicleFee = FeeType.builder().id(11).name("Phi gui xe").build();
        Household h1 = household(1, "101", HouseholdStatus.ACTIVE, "Nguyen Van A");
        Household h2 = household(2, "102", HouseholdStatus.ACTIVE, "Tran Thi B");
        List<FeeCollection> collections = new ArrayList<>(List.of(
                collection(1, batch, h1, area, 100_000, true, false),
                collection(2, batch, h1, vehicleFee, 50_000, false, false),
                collection(3, batch, h2, area, 200_000, false, false),
                collection(4, batch, h2, vehicleFee, 70_000, false, true)));
        FeeBatchRepository batchRepo = mock(FeeBatchRepository.class);
        when(batchRepo.findById(1)).thenReturn(Optional.of(batch));
        FeeCollectionRepository collectionRepo = mock(FeeCollectionRepository.class);
        when(collectionRepo.findAllByFeeBatchId(1)).thenReturn(collections);
        StatisticsService service = new StatisticsService(batchRepo, collectionRepo,
                mock(DonationCampaignRepository.class), mock(DonationRepository.class),
                mock(VehicleRepository.class), mock(HistoryRecordService.class));

        assertThrows(InvalidRequestException.class,
                () -> service.householdQuery(1, null, null, "BOGUS", null, null));

        var byApartment = service.householdQuery(1, null, null, null, "101", null);
        assertEquals(1, byApartment.rows().size());
        assertEquals(Integer.valueOf(1), byApartment.rows().get(0).householdId());
        var byHead = service.householdQuery(1, null, null, null, null, "tran thi");
        assertEquals(1, byHead.rows().size());
        assertEquals(Integer.valueOf(2), byHead.rows().get(0).householdId());

        var detailView = service.householdQuery(1, 2, null, null, null, null);
        var detail = detailView.detail();
        assertEquals(200_000, detail.requiredVnd());
        assertEquals(2, detail.items().size());
        var voidedRow = detail.items().stream().filter(i -> i.voided()).findFirst().orElseThrow();
        assertTrue(voidedRow.replaced());
        assertTrue(detail.items().stream().filter(i -> !i.voided()).noneMatch(i -> i.replaced()));
    }

    private FeeCollection collection(int id, FeeBatch batch, Household household, FeeType type,
                                     double amount, boolean paid, boolean voided) {
        return FeeCollection.builder().id(id).household(household).feeType(type).feeBatch(batch)
                .amount(amount).isPaid(paid).voided(voided).dueDate(batch.getDueDate())
                .snapshotApartmentNumber(household.getApartmentNumber())
                .snapshotHeadName(household.getOwnerName()).createdBy("system").build();
    }

    // ---------- UC061 ----------

    @Test
    void uc061ParkingHouseholdsDrillsDownByTypeForResidingHouseholdsOnly() {
        Household h1 = household(1, "101", HouseholdStatus.ACTIVE, "Ten Tinh");
        Household h2 = household(2, "102", HouseholdStatus.ACTIVE, "Ten Tinh 2");
        Household h3 = household(3, "103", HouseholdStatus.ENDED, "Ten Cu");
        Resident r1 = Resident.builder().id(1).household(h1).fullName("Nguyen Van A").isOwner(true).build();
        Resident r2 = Resident.builder().id(2).household(h2).fullName("Tran Thi B").isOwner(true).build();
        Map<Integer, List<PopulationChange>> changes = Map.of(
                1, List.of(popChange(r1, h1, ChangeType.MOVE_IN, LocalDate.of(2026, 1, 1))),
                2, List.of(
                        popChange(r2, h2, ChangeType.MOVE_IN, LocalDate.of(2026, 1, 1)),
                        popChange(r2, h2, ChangeType.MOVE_OUT, LocalDate.of(2026, 6, 1))));
        ResidentRepository residents = mock(ResidentRepository.class);
        when(residents.findAll()).thenReturn(List.of(r1, r2));
        when(residents.findAllByHouseholdId(1)).thenReturn(List.of(r1));
        when(residents.findAllByHouseholdId(2)).thenReturn(List.of(r2));
        PopulationChangeRepository changeRepo = mock(PopulationChangeRepository.class);
        when(changeRepo.findAllByResidentIdOrderByStartDateAscCreatedAtAsc(any()))
                .thenAnswer(inv -> changes.getOrDefault(inv.getArgument(0), List.of()));
        VehicleRepository vehicles = mock(VehicleRepository.class);
        when(vehicles.findAll()).thenReturn(List.of(
                vehicle(61, h1, VehicleType.CAR), vehicle(62, h1, VehicleType.MOTORBIKE),
                vehicle(63, h2, VehicleType.CAR), vehicle(64, h3, VehicleType.CAR)));
        StatisticsService service = new StatisticsService(mock(FeeBatchRepository.class),
                mock(FeeCollectionRepository.class), mock(DonationCampaignRepository.class),
                mock(DonationRepository.class), vehicles, mock(HistoryRecordService.class),
                residents, changeRepo);

        var cars = service.parkingHouseholds("CAR");
        assertEquals(1, cars.households().size());
        assertEquals(1, cars.households().get(0).carCount());
        assertEquals(0, cars.households().get(0).motorbikeCount());
        assertEquals("Nguyen Van A", cars.households().get(0).headName());

        var all = service.parkingHouseholds(null);
        assertEquals(1, all.households().size());
        assertEquals(2, all.households().get(0).totalCount());
        assertEquals("ALL", all.vehicleType());

        var stats = service.parkingStats();
        assertEquals(2, stats.totalVehicles());
        assertNull(stats.message());

        assertThrows(InvalidRequestException.class, () -> service.parkingHouseholds("BOAT"));
    }

    private PopulationChange popChange(Resident resident, Household household, ChangeType type, LocalDate start) {
        return PopulationChange.builder().resident(resident).household(household)
                .changeType(type).startDate(start).build();
    }

    private Vehicle vehicle(int id, Household household, VehicleType type) {
        return Vehicle.builder().id(id).household(household).licensePlate("29A" + id)
                .type(type).status(VehicleStatus.SENDING).isActive(true).build();
    }
}
