package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Ownership;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.ApartmentRepository;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.OwnershipRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.OwnerType;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import com.bluemoon.apartment.domain.vocabulary.ResidencyStatus;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Đợt B1 lộ trình 54 UC PARTIAL: tra cứu thuần đọc UC001/002/005/006/010/011/024. */
class SrsPlanWaveB1Test {

    private Household household(int id, String apt, HouseholdStatus status, String ownerName) {
        Household.HouseholdBuilder b = Household.builder().id(id).householdCode("HH" + id)
                .apartmentNumber(apt).ownerName(ownerName).status(status)
                .phoneNumber("0909000000").contactEmail("lienhe" + id + "@example.com");
        if (status == HouseholdStatus.ENDED) {
            b.endedDate(LocalDate.of(2026, 1, 15));
        }
        return b.build();
    }

    private Resident resident(int id, Household household, String name, boolean owner, String phone) {
        return Resident.builder().id(id).household(household).fullName(name)
                .dateOfBirth(LocalDate.of(1990, 1, 1)).gender(Gender.MALE)
                .idCardNumber("ID" + id).relationshipWithOwner(RelationshipType.OTHER)
                .isOwner(owner).phoneNumber(phone).build();
    }

    private PopulationChange change(int id, Resident resident, Household household, ChangeType type,
                                    LocalDate start, LocalDate end) {
        return PopulationChange.builder().id(id).resident(resident).household(household)
                .changeType(type).startDate(start).endDate(end).createdBy("admin.test")
                .createdAt(LocalDateTime.of(2026, 1, 1, 8, 0)).build();
    }

    private PopulationChangeRepository changesByResident(Map<Integer, List<PopulationChange>> map) {
        PopulationChangeRepository repo = mock(PopulationChangeRepository.class);
        when(repo.findAllByResidentIdOrderByStartDateAscCreatedAtAsc(any()))
                .thenAnswer(inv -> map.getOrDefault(inv.getArgument(0), List.of()));
        when(repo.findAllByHouseholdId(any())).thenAnswer(inv -> map.values().stream()
                .flatMap(List::stream)
                .filter(c -> c.getHousehold() != null && c.getHousehold().getId().equals(inv.getArgument(0)))
                .toList());
        return repo;
    }

    // ---------- UC001/UC002 ----------

    @Test
    void uc001ResidentSearchDefaultsToResidingAndFiltersByNamePhoneApartment() {
        Household h101 = household(1, "101", HouseholdStatus.ACTIVE, "Nguyen Van An");
        Household h102 = household(2, "102", HouseholdStatus.ACTIVE, "Tran Van Cu");
        Resident residing = resident(1, h101, "Nguyễn Văn An", true, "0909123456");
        Resident ended = resident(2, h102, "Trần Văn Cư", true, "0911222333");
        Map<Integer, List<PopulationChange>> changes = Map.of(
                1, List.of(change(11, residing, h101, ChangeType.MOVE_IN, LocalDate.of(2026, 1, 1), null)),
                2, List.of(
                        change(21, ended, h102, ChangeType.MOVE_IN, LocalDate.of(2025, 1, 1), null),
                        change(22, ended, h102, ChangeType.MOVE_OUT, LocalDate.of(2026, 2, 1), null)));
        ResidentRepository residents = mock(ResidentRepository.class);
        when(residents.findAll()).thenReturn(List.of(residing, ended));
        ResidentService service = new ResidentService(residents, mock(HouseholdRepository.class),
                changesByResident(changes), mock(HistoryRecordService.class));

        var page = service.searchResidents(null, null, null, null, null, PageRequest.of(0, 5));
        assertEquals(1, page.getTotalElements());
        assertEquals(Integer.valueOf(1), page.getContent().get(0).id());
        assertEquals(ResidencyStatus.PERMANENT, page.getContent().get(0).residencyStatus());
        assertEquals("101", page.getContent().get(0).apartmentNumber());
        assertEquals("Chủ hộ", page.getContent().get(0).householdRole());

        var byName = service.searchResidents(null, "nguyen van", null, "ALL", null, PageRequest.of(0, 5));
        assertEquals(1, byName.getTotalElements());
        var endedScope = service.searchResidents(null, null, null, "ENDED", null, PageRequest.of(0, 5));
        assertEquals(1, endedScope.getTotalElements());
        assertEquals(Integer.valueOf(2), endedScope.getContent().get(0).id());
        assertNull(endedScope.getContent().get(0).householdRole());
        var byApartment = service.searchResidents("102", null, "0911", "ALL", null, PageRequest.of(0, 5));
        assertEquals(1, byApartment.getTotalElements());

        assertThrows(InvalidRequestException.class,
                () -> service.searchResidents(null, null, "09", null, null, PageRequest.of(0, 5)));
        assertThrows(InvalidRequestException.class,
                () -> service.searchResidents(null, null, "0909abc", null, null, PageRequest.of(0, 5)));
        assertThrows(InvalidRequestException.class,
                () -> service.searchResidents(null, null, null, "FOO", null, PageRequest.of(0, 5)));
        assertThrows(InvalidRequestException.class,
                () -> service.searchResidents(null, null, null, null, null, PageRequest.of(0, 7)));
    }

    @Test
    void uc002ResidentDetailShowsHouseholdBlockAndPagedHistoryDesc() {
        Household h101 = household(1, "101", HouseholdStatus.ACTIVE, "Chu Ho Cu");
        Resident owner = resident(9, h101, "Chu Ho Hien Tai", true, "0909000000");
        Resident member = resident(1, h101, "Nguyễn Văn An", false, "0909123456");
        LocalDate absenceEnd = LocalDate.now().plusMonths(1);
        Map<Integer, List<PopulationChange>> changes = Map.of(1, List.of(
                change(11, member, h101, ChangeType.MOVE_IN, LocalDate.now().minusMonths(6), null),
                change(12, member, h101, ChangeType.TEMPORARY_ABSENCE,
                        LocalDate.now().minusMonths(1), absenceEnd)));
        ResidentRepository residents = mock(ResidentRepository.class);
        when(residents.findById(1)).thenReturn(Optional.of(member));
        when(residents.findAllByHouseholdId(1)).thenReturn(List.of(owner, member));
        ResidentService service = new ResidentService(residents, mock(HouseholdRepository.class),
                changesByResident(changes), mock(HistoryRecordService.class));

        var detail = service.getDetail(1, PageRequest.of(0, 5));
        assertTrue(detail.householdIsCurrent());
        assertEquals("101", detail.apartmentNumber());
        assertEquals("Chu Ho Hien Tai", detail.headName());
        assertEquals(ResidencyStatus.TEMPORARY_ABSENCE, detail.resident().residencyStatus());
        assertEquals(absenceEnd.plusDays(1), detail.resident().expectedEndDate());
        assertEquals(2, detail.history().getTotalElements());
        assertEquals(ChangeType.TEMPORARY_ABSENCE, detail.history().getContent().get(0).changeType());
        assertEquals("admin.test", detail.history().getContent().get(0).createdBy());
        assertEquals("101", detail.history().getContent().get(0).apartmentNumber());
    }

    // ---------- UC005/UC006 ----------

    private HouseholdService householdService(HouseholdRepository households, ResidentRepository residents,
                                                PopulationChangeRepository changes) {
        return new HouseholdService(households, residents, mock(DonationRepository.class),
                mock(FeeCollectionRepository.class), changes, mock(ApartmentRepository.class),
                mock(HistoryRecordService.class));
    }

    @Test
    void uc005HouseholdListCountsOnlyResidingAndFiltersByHeadAndStatus() {
        Household active = household(1, "101", HouseholdStatus.ACTIVE, "Ten Tinh Cu");
        Household ended = household(2, "102", HouseholdStatus.ENDED, "Ten Tinh Cu");
        Resident head = resident(1, active, "Nguyễn Văn An", true, "0909");
        Resident member = resident(2, active, "Nguyễn Thị Bình", false, "0908");
        Resident left = resident(3, active, "Nguyễn Văn Đã Rời", false, "0907");
        Resident endedHead = resident(4, ended, "Trần Văn Cư", true, "0906");
        Map<Integer, List<PopulationChange>> changes = Map.of(
                1, List.of(change(11, head, active, ChangeType.MOVE_IN, LocalDate.of(2026, 1, 1), null)),
                2, List.of(change(12, member, active, ChangeType.MOVE_IN, LocalDate.of(2026, 1, 1), null)),
                3, List.of(
                        change(13, left, active, ChangeType.MOVE_IN, LocalDate.of(2026, 1, 1), null),
                        change(14, left, active, ChangeType.MOVE_OUT, LocalDate.of(2026, 3, 1), null)),
                4, List.of(change(15, endedHead, ended, ChangeType.MOVE_IN, LocalDate.of(2025, 1, 1), null)));
        HouseholdRepository households = mock(HouseholdRepository.class);
        when(households.findAll()).thenReturn(List.of(ended, active));
        ResidentRepository residents = mock(ResidentRepository.class);
        when(residents.findAllByHouseholdId(1)).thenReturn(List.of(head, member, left));
        when(residents.findAllByHouseholdId(2)).thenReturn(List.of(endedHead));
        HouseholdService service = householdService(households, residents, changesByResident(changes));

        var activeOnly = service.listHouseholds(null, null, null, PageRequest.of(0, 5));
        assertEquals(1, activeOnly.getTotalElements());
        assertEquals(Integer.valueOf(2), activeOnly.getContent().get(0).residentCount());
        assertEquals(HouseholdStatus.ACTIVE, activeOnly.getContent().get(0).status());
        assertEquals("Nguyễn Văn An", activeOnly.getContent().get(0).headName());

        var endedByHead = service.listHouseholds(null, "tran van", "ENDED", PageRequest.of(0, 5));
        assertEquals(1, endedByHead.getTotalElements());
        assertNull(endedByHead.getContent().get(0).residentCount());
        assertEquals(LocalDate.of(2026, 1, 15), endedByHead.getContent().get(0).endedDate());

        assertThrows(InvalidRequestException.class,
                () -> service.listHouseholds(null, null, "FOO", PageRequest.of(0, 5)));
        assertThrows(InvalidRequestException.class,
                () -> service.listHouseholds(null, null, null, PageRequest.of(0, 7)));
    }

    @Test
    void uc006HouseholdDetailListsResidingMembersHeadFirstAndEndedHouseholdLeavers() {
        Household active = household(1, "101", HouseholdStatus.ACTIVE, "Ten Tinh");
        Resident member = resident(2, active, "Nguyễn Thị Bình", false, "0908");
        Resident head = resident(1, active, "Nguyễn Văn An", true, "0909");
        Resident left = resident(3, active, "Nguyễn Văn Đã Rời", false, "0907");
        Map<Integer, List<PopulationChange>> changes = Map.of(
                1, List.of(change(11, head, active, ChangeType.MOVE_IN, LocalDate.of(2026, 1, 1), null)),
                2, List.of(change(12, member, active, ChangeType.MOVE_IN, LocalDate.of(2026, 1, 1), null)),
                3, List.of(
                        change(13, left, active, ChangeType.MOVE_IN, LocalDate.of(2026, 1, 1), null),
                        change(14, left, active, ChangeType.MOVE_OUT, LocalDate.of(2026, 3, 1), null)));
        HouseholdRepository households = mock(HouseholdRepository.class);
        when(households.findById(1)).thenReturn(Optional.of(active));
        ResidentRepository residents = mock(ResidentRepository.class);
        when(residents.findAllByHouseholdId(1)).thenReturn(List.of(member, left, head));
        HouseholdService service = householdService(households, residents, changesByResident(changes));

        var detail = service.getDetail(1, PageRequest.of(0, 5));
        assertEquals(HouseholdStatus.ACTIVE, detail.status());
        assertEquals("lienhe1@example.com", detail.contactEmail());
        assertEquals("0909000000", detail.contactPhoneNumber());
        assertTrue(detail.headIsCurrent());
        assertEquals(2, detail.members().getTotalElements());
        assertEquals(Integer.valueOf(1), detail.members().getContent().get(0).resident().id());
        assertEquals("Chủ hộ", detail.members().getContent().get(0).resident().householdRole());
        assertEquals(ChangeType.MOVE_IN,
                detail.members().getContent().get(0).latestChangeInHousehold().changeType());

        Household ended = household(2, "102", HouseholdStatus.ENDED, "Ten Cu");
        Resident former = resident(4, household(9, "109", HouseholdStatus.ACTIVE, "X"), "Trần Văn Cư", true, "0906");
        Map<Integer, List<PopulationChange>> endedChanges = Map.of(4, List.of(
                change(21, former, ended, ChangeType.MOVE_IN, LocalDate.of(2025, 1, 1), null),
                change(22, former, ended, ChangeType.MOVE_OUT, LocalDate.of(2026, 1, 10), null)));
        HouseholdRepository households2 = mock(HouseholdRepository.class);
        when(households2.findById(2)).thenReturn(Optional.of(ended));
        ResidentRepository residents2 = mock(ResidentRepository.class);
        when(residents2.findAllByHouseholdId(2)).thenReturn(List.of(former));
        HouseholdService service2 = householdService(households2, residents2, changesByResident(endedChanges));

        var endedDetail = service2.getDetail(2, PageRequest.of(0, 5));
        assertEquals(1, endedDetail.members().getTotalElements());
        var view = endedDetail.members().getContent().get(0);
        assertNull(view.resident().householdRole());
        assertEquals(ChangeType.MOVE_OUT, view.leaveChange().changeType());
        assertEquals(LocalDate.of(2026, 1, 15), endedDetail.endedDate());
    }

    // ---------- UC010/UC011 ----------

    @Test
    void uc010ApartmentListFiltersNumberCodeAreaHalfOpenAndOwner() {
        ApartmentRepository apartments = mock(ApartmentRepository.class);
        OwnershipRepository ownerships = mock(OwnershipRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        Apartment a1 = Apartment.builder().id(1).code("CH-001").apartmentNumber("A-101").floor(1)
                .type("Studio").areaM2(50.0).build();
        Apartment a2 = Apartment.builder().id(2).code("CH-002").apartmentNumber("A-102").floor(2)
                .type("Studio").areaM2(80.0).build();
        Ownership owner1 = Ownership.builder().id(1).apartment(a1).ownerType(OwnerType.INDIVIDUAL)
                .name("Nguyễn An").startDate(LocalDate.of(2026, 1, 1)).build();
        Ownership owner2 = Ownership.builder().id(2).apartment(a2).ownerType(OwnerType.INDIVIDUAL)
                .name("Tran B").startDate(LocalDate.of(2026, 1, 1)).build();
        whoStubOwnerships(ownerships, Map.of(1, List.of(owner1), 2, List.of(owner2)));
        when(apartments.findAll()).thenReturn(List.of(a2, a1));
        when(households.findAllByApartmentId(any())).thenReturn(List.of());
        ApartmentService service = new ApartmentService(apartments, ownerships, households);

        var byArea = service.list(0, 5, null, null, null, "studio", 40.0, 60.0, null, null);
        assertEquals(1, byArea.getTotalElements());
        assertEquals("A-101", byArea.getContent().get(0).apartmentNumber());
        var halfOpen = service.list(0, 5, null, null, null, null, null, 50.0, null, null);
        assertEquals(0, halfOpen.getTotalElements());
        var byCode = service.list(0, 5, null, "ch-002", null, null, null, null, null, null);
        assertEquals(1, byCode.getTotalElements());
        var byOwner = service.list(0, 5, "a-10", null, null, null, null, null, "nguyen", null);
        assertEquals(1, byOwner.getTotalElements());

        assertThrows(InvalidRequestException.class,
                () -> service.list(0, 5, null, null, 0, null, null, null, null, null));
        assertThrows(InvalidRequestException.class,
                () -> service.list(0, 5, null, null, null, null, 60.0, 40.0, null, null));
        assertThrows(InvalidRequestException.class,
                () -> service.list(0, 5, null, null, null, null, 0.0, null, null, null));
        assertThrows(InvalidRequestException.class,
                () -> service.list(0, 7, null, null, null, null, null, null, null, null));
    }

    @Test
    void uc011ApartmentDetailShowsCurrentHouseholdAndEffectiveEndDate() {
        ApartmentRepository apartments = mock(ApartmentRepository.class);
        OwnershipRepository ownerships = mock(OwnershipRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        Apartment a1 = Apartment.builder().id(1).code("CH-001").apartmentNumber("A-101").floor(1)
                .type("Studio").areaM2(50.0).build();
        Ownership current = Ownership.builder().id(2).apartment(a1).ownerType(OwnerType.INDIVIDUAL)
                .name("Chu Moi").startDate(LocalDate.of(2026, 6, 1)).build();
        Ownership old = Ownership.builder().id(1).apartment(a1).ownerType(OwnerType.INDIVIDUAL)
                .name("Chu Cu").startDate(LocalDate.of(2025, 1, 1)).endDate(LocalDate.of(2026, 5, 31)).build();
        whoStubOwnerships(ownerships, Map.of(1, List.of(current)));
        when(ownerships.findAllByApartmentIdOrderByStartDateDesc(1)).thenReturn(List.of(current, old));
        when(apartments.findById(1)).thenReturn(Optional.of(a1));
        Household currentHousehold = household(5, "A-101", HouseholdStatus.ACTIVE, "Nguyễn An");
        currentHousehold.setPhoneNumber("0909123456");
        when(households.findAllByApartmentId(1)).thenReturn(List.of(currentHousehold));
        ApartmentService service = new ApartmentService(apartments, ownerships, households);

        var detail = service.getDetail(1, 0, 5);
        assertTrue(detail.occupied());
        assertEquals(Integer.valueOf(5), detail.currentHouseholdId());
        assertEquals("Nguyễn An", detail.currentHeadName());
        assertEquals("0909123456", detail.currentHouseholdPhoneNumber());
        assertEquals("lienhe5@example.com", detail.currentHouseholdContactEmail());
        assertEquals(2, detail.ownershipHistory().getTotalElements());
        var oldRow = detail.ownershipHistory().getContent().stream()
                .filter(o -> o.id() == 1).findFirst().orElseThrow();
        assertEquals(LocalDate.of(2026, 6, 1), oldRow.effectiveEndDate());
        assertThrows(InvalidRequestException.class, () -> service.getDetail(1, 0, 7));
    }

    private void whoStubOwnerships(OwnershipRepository ownerships, Map<Integer, List<Ownership>> byApartment) {
        when(ownerships.findAllByApartmentIdAndEndDateIsNull(any()))
                .thenAnswer(inv -> byApartment.getOrDefault(inv.getArgument(0), List.of()));
        when(ownerships.findAllByApartmentIdOrderByStartDateDesc(any()))
                .thenAnswer(inv -> byApartment.getOrDefault(inv.getArgument(0), List.of()));
    }

    // ---------- UC024 ----------

    @Test
    void uc024AccountListExcludesCancelledByDefaultAndFiltersResidentInfo() {
        Household h101 = household(1, "101", HouseholdStatus.ACTIVE, "Nguyen Van An");
        Resident aliceResident = resident(1, h101, "Nguyễn Văn An", true, "0909");
        AppUser alice = AppUser.builder().id("1").username("alice").email("alice@example.com")
                .name("Alice").status(AccountStatus.ACTIVE).resident(aliceResident)
                .roles(Set.of(UserRole.USER)).build();
        AppUser bob = AppUser.builder().id("2").username("bob").email("bob@example.com")
                .name("Bob").status(AccountStatus.CANCELLED).roles(Set.of(UserRole.USER)).build();
        AppUser released = AppUser.builder().id("3").username("alice2~1a2b3c4d")
                .email("old@example.com").name("Alice2").status(AccountStatus.CANCELLED)
                .roles(Set.of(UserRole.USER)).build();
        AppUserRepository users = mock(AppUserRepository.class);
        when(users.findAll()).thenReturn(List.of(bob, alice, released));
        UserService service = new UserService(users, mock(PasswordEncoder.class),
                mock(ResidentRepository.class), mock(ResidencyService.class));

        var defaults = service.listAccounts(null, null, null, null, null, PageRequest.of(0, 20));
        assertEquals(1, defaults.getTotalElements());
        assertEquals("Nguyễn Văn An", defaults.getContent().get(0).residentFullName());
        assertEquals("101", defaults.getContent().get(0).apartmentNumber());
        assertEquals(Boolean.FALSE, defaults.getContent().get(0).passwordInvalidated());

        var cancelled = service.listAccounts(AccountStatus.CANCELLED, null, "alice2", null, null,
                PageRequest.of(0, 20));
        assertEquals(1, cancelled.getTotalElements());
        assertEquals(Boolean.TRUE, cancelled.getContent().get(0).usernameReleased());

        var byResidentAndApartment = service.listAccounts(null, null, null, "nguyen van", "101",
                PageRequest.of(0, 20));
        assertEquals(1, byResidentAndApartment.getTotalElements());
        assertThrows(InvalidRequestException.class,
                () -> service.listAccounts(null, null, null, null, null, PageRequest.of(0, 7)));
    }
}
