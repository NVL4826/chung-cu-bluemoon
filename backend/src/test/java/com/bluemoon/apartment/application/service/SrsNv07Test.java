package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.response.Nv07Stats;
import com.bluemoon.apartment.api.response.ResidencyProfile;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.DonationType;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Ownership;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.repository.ApartmentRepository;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.OwnershipRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;
import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.OwnerType;
import com.bluemoon.apartment.domain.vocabulary.VehicleStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Đối chiếu SRS NV07 (UC057-UC062) và UC015: thống kê chỉ tính khoản chưa vô hiệu, đã nộp hiệu lực. */
class SrsNv07Test {

    private static class Fixture {
        final FeeBatch batch = FeeBatch.builder().id(1).name("Dot 12/2026").period(YearMonth.of(2026, 12))
                .dueDate(LocalDate.of(2026, 12, 10)).status(FeeBatchStatus.ISSUED).build();
        final FeeType area = FeeType.builder().id(10).name("Phi dien tich").build();
        final FeeType vehicleFee = FeeType.builder().id(11).name("Phi gui xe").build();

        final Household h1 = Household.builder().id(1).householdCode("HH01").apartmentNumber("101")
                .ownerName("Nguyen Van A").status(HouseholdStatus.ACTIVE).build();
        final Household h2 = Household.builder().id(2).householdCode("HH02").apartmentNumber("102")
                .ownerName("Tran Thi B").status(HouseholdStatus.ACTIVE).build();
        final Household h3 = Household.builder().id(3).householdCode("HH03").apartmentNumber("103")
                .ownerName("Le Van C").status(HouseholdStatus.ENDED).build();

        final List<FeeCollection> collections = new ArrayList<>();
        final List<Vehicle> vehicles = new ArrayList<>();

        final StatisticsService stats;
        final ResidencyProfileService profiles;
        final HistoryRecordService history;

        Fixture() {
            collection(1, h1, area, 100_000, true);
            collection(2, h1, vehicleFee, 50_000, false);
            collection(3, h2, area, 200_000, false);
            FeeCollection voided = collection(4, h2, vehicleFee, 70_000, false);
            voided.setVoided(true);
            collection(5, h3, area, 300_000, true);

            FeeBatchRepository batchRepo = mock(FeeBatchRepository.class);
            when(batchRepo.findById(1)).thenReturn(Optional.of(batch));
            FeeCollectionRepository collectionRepo = mock(FeeCollectionRepository.class);
            when(collectionRepo.findAllByFeeBatchId(1)).thenReturn(collections);

            DonationCampaignRepository campaignRepo = mock(DonationCampaignRepository.class);
            when(campaignRepo.findById(any())).thenAnswer(inv -> campaigns.stream()
                    .filter(c -> c.getId().equals(inv.getArgument(0))).findFirst());
            DonationRepository donationRepo = mock(DonationRepository.class);
            when(donationRepo.findAllByDonationCampaignId(any())).thenAnswer(inv -> donations.stream()
                    .filter(d -> d.getDonationCampaign().getId().equals(inv.getArgument(0))).toList());

            VehicleRepository vehicleRepo = mock(VehicleRepository.class);
            when(vehicleRepo.findAll()).thenAnswer(inv -> vehicles);

            history = mock(HistoryRecordService.class);
            this.stats = new StatisticsService(batchRepo, collectionRepo, campaignRepo, donationRepo,
                    vehicleRepo, history);

            this.apartments.add(a1);
            this.apartments.add(a2);
            this.households.add(hh1);
            this.households.add(hh2);
            this.residents.add(r1);
            this.residents.add(r2);
            ApartmentRepository apartmentRepo = mock(ApartmentRepository.class);
            when(apartmentRepo.findAll()).thenReturn(apartments);
            when(apartmentRepo.findById(any())).thenAnswer(inv -> apartments.stream()
                    .filter(a -> a.getId().equals(inv.getArgument(0))).findFirst());
            HouseholdRepository householdRepo = mock(HouseholdRepository.class);
            when(householdRepo.findAll()).thenReturn(households);
            when(householdRepo.findById(any())).thenAnswer(inv -> households.stream()
                    .filter(h -> h.getId().equals(inv.getArgument(0))).findFirst());
            OwnershipRepository ownershipRepo = mock(OwnershipRepository.class);
            when(ownershipRepo.findAllByApartmentIdOrderByStartDateDesc(any())).thenAnswer(inv ->
                    ownerships.stream().filter(o -> o.getApartment().getId().equals(inv.getArgument(0))).toList());
            ResidentRepository residentRepo = mock(ResidentRepository.class);
            when(residentRepo.findAllByHouseholdId(any())).thenAnswer(inv -> residents.stream()
                    .filter(r -> r.getHousehold() != null
                            && r.getHousehold().getId().equals(inv.getArgument(0))).toList());
            when(residentRepo.findById(any())).thenAnswer(inv -> residents.stream()
                    .filter(r -> r.getId().equals(inv.getArgument(0))).findFirst());
            PopulationChangeRepository changeRepo = mock(PopulationChangeRepository.class);
            when(changeRepo.findAllByHouseholdId(any())).thenAnswer(inv -> populationChanges.stream()
                    .filter(c -> c.getHousehold() != null
                            && c.getHousehold().getId().equals(inv.getArgument(0))).toList());
            when(changeRepo.findAllByResidentId(any())).thenAnswer(inv -> populationChanges.stream()
                    .filter(c -> c.getResident().getId().equals(inv.getArgument(0))).toList());
            this.profiles = new ResidencyProfileService(apartmentRepo, ownershipRepo, householdRepo,
                    residentRepo, changeRepo, history);
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken("boss.test", "n/a", List.of()));
        }

        FeeCollection collection(int id, Household household, FeeType type, double amount, boolean paid) {
            FeeCollection c = FeeCollection.builder().id(id).household(household).feeType(type)
                    .feeBatch(batch).amount(amount).isPaid(paid).voided(false).dueDate(batch.getDueDate())
                    .snapshotApartmentNumber(household.getApartmentNumber())
                    .snapshotHeadName(household.getOwnerName()).createdBy("system").build();
            collections.add(c);
            return c;
        }

        final List<DonationCampaign> campaigns = new ArrayList<>();
        final List<Donation> donations = new ArrayList<>();
        final List<Apartment> apartments = new ArrayList<>();
        final List<Household> households = new ArrayList<>();
        final List<Resident> residents = new ArrayList<>();
        final List<Ownership> ownerships = new ArrayList<>();
        final List<PopulationChange> populationChanges = new ArrayList<>();

        final Apartment a1 = Apartment.builder().id(1).code("CH01").apartmentNumber("101").floor(1)
                .type("2PN").areaM2(60.0).build();
        final Apartment a2 = Apartment.builder().id(2).code("CH02").apartmentNumber("201").floor(2)
                .type("3PN").areaM2(80.0).build();
        final Household hh1 = Household.builder().id(11).householdCode("H11").apartment(a1)
                .apartmentNumber("101").ownerName("Nguyen Van A").status(HouseholdStatus.ACTIVE)
                .registrationDate(LocalDateTime.of(2026, 1, 1, 8, 0)).build();
        final Household hh2 = Household.builder().id(12).householdCode("H12").apartment(a2)
                .apartmentNumber("201").ownerName("Tran Thi B").status(HouseholdStatus.ENDED)
                .registrationDate(LocalDateTime.of(2025, 1, 1, 8, 0))
                .endedDate(LocalDate.of(2025, 6, 1)).build();
        final Resident r1 = Resident.builder().id(21).household(hh1).fullName("Nguyen Van A")
                .dateOfBirth(LocalDate.of(1980, 5, 2)).isOwner(true).phoneNumber("0909123456")
                .email("a@example.com").build();
        final Resident r2 = Resident.builder().id(22).household(hh1).fullName("Nguyen Thi D")
                .dateOfBirth(LocalDate.of(1985, 3, 1)).isOwner(false).build();
        final Ownership o1 = Ownership.builder().id(31).apartment(a1).ownerType(OwnerType.INDIVIDUAL)
                .name("Nguyen Van A").startDate(LocalDate.of(2024, 1, 1)).createdBy("system").build();
        final PopulationChange moveIn = PopulationChange.builder().id(41).resident(r1).household(hh1)
                .changeType(ChangeType.MOVE_IN).startDate(LocalDate.of(2026, 2, 1)).isApproved(true).build();
        final PopulationChange moveOut = PopulationChange.builder().id(42).resident(r2).household(hh1)
                .changeType(ChangeType.MOVE_OUT).startDate(LocalDate.of(2026, 12, 5)).isApproved(true).build();
    }

    private Fixture fixture() {
        Fixture f = new Fixture();
        f.ownerships.add(f.o1);
        f.populationChanges.add(f.moveIn);
        f.populationChanges.add(f.moveOut);
        return f;
    }

    private static Nv07Stats.HouseholdRow row(Nv07Stats.HouseholdQueryView view, int householdId) {
        return view.rows().stream().filter(r -> r.householdId() == householdId).findFirst().orElseThrow();
    }

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void householdQueryAppliesTypeFilterAndReportsBothTotals() {
        Fixture f = fixture();
        var all = f.stats.householdQuery(1, null, null, null);
        assertEquals(650_000, all.batchRequiredVnd());
        assertEquals(400_000, all.batchPaidVnd());
        assertEquals(250_000, all.batchOutstandingVnd());
        assertEquals(3, all.rows().size());
        assertEquals("PARTIALLY_PAID", row(all, 1).status());
        assertEquals("NOT_PAID", row(all, 2).status());
        assertEquals("PAID", row(all, 3).status());
        assertEquals(50_000, row(all, 1).outstandingVnd());
        assertTrue(all.viewedAt().matches("\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}"));

        var areaOnly = f.stats.householdQuery(1, null, 10, null);
        assertEquals(650_000, areaOnly.batchRequiredVnd());
        assertEquals(600_000, areaOnly.listedRequiredVnd());
        assertEquals(400_000, areaOnly.listedPaidVnd());
        assertEquals(200_000, areaOnly.listedOutstandingVnd());

        var onlyH2 = f.stats.householdQuery(1, 2, null, "NOT_PAID");
        assertEquals(1, onlyH2.rows().size());
        var detail = f.stats.householdQuery(1, 1, null, null).detail();
        assertEquals(2, detail.items().size());
        assertEquals(150_000, detail.requiredVnd());
        assertEquals(50_000, detail.outstandingVnd());
        assertTrue(detail.items().stream().anyMatch(i -> i.feeTypeId() == 10 && i.paidVnd() == 100_000));
    }

    @Test
    void householdQueryTypeFilterWithNoMatchingFeeReturnsEmptyRows() {
        Fixture f = fixture();
        var none = f.stats.householdQuery(1, null, 99, null);
        assertEquals(0, none.rows().size());
        assertEquals(0, none.listedRequiredVnd());
        assertTrue(none.detail() == null);
    }

    @Test
    void statisticsRejectDraftOrCancelledBatch() {
        FeeBatch draft = FeeBatch.builder().id(2).name("Draft").period(YearMonth.of(2026, 12))
                .status(FeeBatchStatus.DRAFT).build();
        FeeBatchRepository batchRepo = mock(FeeBatchRepository.class);
        when(batchRepo.findById(2)).thenReturn(Optional.of(draft));
        StatisticsService service = new StatisticsService(batchRepo, mock(FeeCollectionRepository.class),
                mock(DonationCampaignRepository.class), mock(DonationRepository.class),
                mock(VehicleRepository.class), mock(HistoryRecordService.class));

        assertEquals("Fee batch has not been issued", assertThrows(InvalidRequestException.class,
                () -> service.householdQuery(2, null, null, null)).getMessage());
        assertEquals("Fee batch has not been issued", assertThrows(InvalidRequestException.class,
                () -> service.typeSummary(2)).getMessage());
        assertEquals("Fee batch has not been issued", assertThrows(InvalidRequestException.class,
                () -> service.householdCounts(2, LocalDate.now())).getMessage());
        assertEquals("Fee batch has not been issued", assertThrows(InvalidRequestException.class,
                () -> service.overdueList(2, LocalDate.now(), false, null, null)).getMessage());
    }

    @Test
    void overdueListNotYetOverdueStillWritesAuditEntry() {
        Fixture f = fixture();
        var view = f.stats.overdueList(1, LocalDate.of(2026, 12, 1), true, null, null);
        assertTrue(view.households().isEmpty());
        verify(f.history).recordAction(eq("OverdueList"), eq(1), eq("GENERATE"),
                contains("result: empty"));
    }

    @Test
    void typeSummaryCountsHouseholdsPerTypeAndSkipsVoided() {
        Fixture f = fixture();
        var summary = f.stats.typeSummary(1);
        assertEquals(2, summary.rows().size());
        Nv07Stats.TypeRow area = summary.rows().stream().filter(r -> r.feeTypeId() == 10).findFirst().orElseThrow();
        assertEquals(600_000, area.requiredVnd());
        assertEquals(400_000, area.paidVnd());
        assertEquals(3, area.householdsWithFee());
        assertEquals(2, area.householdsPaid());
        Nv07Stats.TypeRow vehicle = summary.rows().stream().filter(r -> r.feeTypeId() == 11).findFirst().orElseThrow();
        assertEquals(50_000, vehicle.requiredVnd());
        assertEquals(1, vehicle.householdsWithFee());
        assertEquals(650_000, summary.totalRequiredVnd());
        assertEquals(250_000, summary.totalOutstandingVnd());
    }

    @Test
    void householdCountsSplitOverdueByCutoff() {
        Fixture f = fixture();
        var late = f.stats.householdCounts(1, LocalDate.of(2026, 12, 11));
        assertEquals(3, late.totalHouseholds());
        assertEquals(1, late.paidAll());
        assertEquals(2, late.unpaidAll());
        assertEquals(2, late.unpaidOverdue());
        assertEquals(0, late.unpaidNotOverdue());
        assertEquals(LocalDate.of(2026, 12, 11), late.cutoffDate());

        var onDueDate = f.stats.householdCounts(1, LocalDate.of(2026, 12, 10));
        assertEquals(0, onDueDate.unpaidOverdue());
        assertEquals(2, onDueDate.unpaidNotOverdue());
    }

    @Test
    void donationStatsRoundsAchievementAndSeparatesRegisteredUnpaid() {
        Fixture f = fixture();
        DonationCampaign campaign = DonationCampaign.builder().id(5).name("Quy tre em")
                .donationType(DonationType.builder().id(3).name("Tien mat").build())
                .status(DonationCampaignStatus.OPEN).startDate(LocalDate.of(2026, 11, 1))
                .endDate(LocalDate.of(2026, 12, 31)).targetAmount(1000.0).build();
        f.campaigns.add(campaign);
        f.donations.add(Donation.builder().id(51).household(f.h1).donationCampaign(campaign)
                .amount(300.0).donationDate(LocalDate.of(2026, 12, 1))
                .registrationStatus(DonationRegistrationStatus.PAID).build());
        f.donations.add(Donation.builder().id(52).household(f.h2).donationCampaign(campaign)
                .amount(200.0).registrationStatus(DonationRegistrationStatus.REGISTERED).build());
        f.donations.add(Donation.builder().id(53).household(f.h1).donationCampaign(campaign)
                .amount(999.0).registrationStatus(DonationRegistrationStatus.CANCELLED).build());

        var stats = f.stats.donationStats(5, true);
        assertEquals(300, stats.donatedTotalVnd());
        assertEquals(1, stats.donatingHouseholds());
        assertEquals(1, stats.registeredUnpaidHouseholds());
        assertEquals("30,0%", stats.achievement());
        assertEquals(1, stats.lines().size());

        campaign.setTargetAmount(1500.0);
        assertEquals("20,0%", f.stats.donationStats(5, false).achievement());
        campaign.setTargetAmount(null);
        assertEquals("—", f.stats.donationStats(5, false).achievement());
        campaign.setStatus(DonationCampaignStatus.DRAFT);
        var draft = f.stats.donationStats(5, true);
        assertEquals(0, draft.donatedTotalVnd());
        assertEquals(0, draft.lines().size());
    }

    @Test
    void parkingStatsCountSendingVehiclesOfActiveHouseholdsOnly() {
        Fixture f = fixture();
        Household activeOther = Household.builder().id(4).householdCode("HH04").apartmentNumber("104")
                .status(HouseholdStatus.ACTIVE).build();
        f.vehicles.add(Vehicle.builder().id(61).household(f.h1).licensePlate("29A11111")
                .type(VehicleType.CAR).status(VehicleStatus.SENDING).isActive(true).build());
        f.vehicles.add(Vehicle.builder().id(62).household(f.h1).licensePlate("29A22222")
                .type(VehicleType.CAR).status(VehicleStatus.PENDING_VERIFICATION).isActive(false).build());
        f.vehicles.add(Vehicle.builder().id(63).household(activeOther).licensePlate("29A33333")
                .type(VehicleType.MOTORBIKE).status(VehicleStatus.SENDING).isActive(true).build());
        f.vehicles.add(Vehicle.builder().id(64).household(f.h3).licensePlate("29A44444")
                .type(VehicleType.CAR).status(VehicleStatus.SENDING).isActive(true).build());

        var stats = f.stats.parkingStats();
        assertEquals(2, stats.totalVehicles());
        assertEquals(2, stats.householdsWithVehicles());
        assertEquals(1, stats.byType().stream().filter(t -> t.type().equals("CAR")).findFirst().orElseThrow().count());
        assertEquals(1, stats.byType().stream().filter(t -> t.type().equals("MOTORBIKE"))
                .findFirst().orElseThrow().count());
    }

    @Test
    void overdueListFiltersUnpaidItemsAndLogsTheListing() {
        Fixture f = fixture();
        var all = f.stats.overdueList(1, LocalDate.of(2026, 12, 11), false, null, null);
        assertEquals(2, all.householdCount());
        assertEquals(250_000, all.totalOutstandingVnd());
        assertEquals("101", all.households().get(0).apartmentNumber());
        assertEquals(1, all.households().get(0).items().size());
        assertFalse(all.households().get(0).items().get(0).feeTypeName().contains("dien tich"));
        verify(f.history).recordAction(eq("OverdueList"), eq(1), eq("GENERATE"),
                contains("total=250000"));

        var overdueOnlyBeforeDue = f.stats.overdueList(1, LocalDate.of(2026, 12, 10), true, null, null);
        assertEquals(0, overdueOnlyBeforeDue.householdCount());
        assertEquals(0, overdueOnlyBeforeDue.totalOutstandingVnd());

        var areaOnly = f.stats.overdueList(1, LocalDate.of(2026, 12, 11), true, null, 10);
        assertEquals(1, areaOnly.householdCount());
        assertEquals(200_000, areaOnly.totalOutstandingVnd());
    }

    @Test
    void residencyProfileValidatesPeriodScopeAndExportsPreview() {
        Fixture f = fixture();
        LocalDate from = LocalDate.of(2026, 12, 1);
        LocalDate to = LocalDate.now();

        assertThrows(InvalidRequestException.class,
                () -> f.profiles.build(null, 1, null, null, from, to, null, null, true, false));
        assertThrows(InvalidRequestException.class,
                () -> f.profiles.build("ALL", null, null, null, to, from, null, null, true, false));
        assertThrows(InvalidRequestException.class,
                () -> f.profiles.build("ALL", null, null, null, from, LocalDate.now().plusDays(1),
                        null, null, true, false));
        assertThrows(InvalidRequestException.class,
                () -> f.profiles.build("HOUSEHOLD", null, 12, null, from, to, null, null, true, false));

        var profile = f.profiles.build("APARTMENT", 1, null, null, from, to,
                " Cong an phuong ", " 123/UB ", true, false);
        assertEquals("APARTMENT", profile.scope());
        assertEquals("Can ho 101", profile.scopeLabel());
        assertEquals("Cong an phuong", profile.agencyName());
        assertEquals("123/UB", profile.documentNumber());
        assertEquals(1, profile.apartmentCount());
        assertEquals(1, profile.householdCount());
        assertEquals(2, profile.memberRowCount());
        assertEquals(2, profile.distinctResidentCount());
        var block = profile.apartments().get(0);
        assertEquals("OCCUPIED", block.statusAtEnd());
        assertEquals(1, block.owners().size());
        assertTrue(block.owners().get(0).effectiveAtEnd());
        var member = block.households().get(0).members().stream()
                .filter(m -> m.residentId() == 21).findFirst().orElseThrow();
        assertTrue(member.head());
        assertTrue(member.changes().stream().anyMatch(c -> c.changeType().equals("MOVE_IN")));
        var left = block.households().get(0).members().stream()
                .filter(m -> m.residentId() == 22).findFirst().orElseThrow();
        assertEquals("MOVE_OUT", left.departureChange());
        assertEquals(LocalDate.of(2026, 12, 5), left.departureDate());

        byte[] csv = f.profiles.exportCsv(profile, true);
        String text = new String(csv, StandardCharsets.UTF_8);
        assertTrue(text.contains("So can,Chu ho,Ho ten"));
        assertTrue(text.contains("Nguyen Van A"));
        assertTrue(text.contains("Dien thoai,Email"));
        verify(f.history).recordAction(eq("ResidencyProfile"), eq(1), contains("file=CSV"));

        // Phạm vi một cư dân: chỉ dòng của cư dân chọn, không khối chủ sở hữu
        var residentProfile = f.profiles.build("RESIDENT", null, null, 21, from, to, null, null, true, false);
        assertEquals(1, residentProfile.memberRowCount());
        assertEquals(0, residentProfile.apartments().get(0).owners().size());
    }
}
