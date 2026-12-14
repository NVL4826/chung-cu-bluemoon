package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ChangeHeadRequest;
import com.bluemoon.apartment.api.request.EndHouseholdRequest;
import com.bluemoon.apartment.api.request.HouseholdRequest;
import com.bluemoon.apartment.api.request.PopulationChangeRequest;
import com.bluemoon.apartment.api.request.UpdateHouseholdContactRequest;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.ApartmentRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** SRS NV01 UC007/UC008/UC009: tạo hộ theo căn hộ, ba thao tác cập nhật hộ và biến động hiệu lực ngay. */
class SrsNv01Uc007008009Test {
    private final HouseholdRepository households = mock(HouseholdRepository.class);
    private final ResidentRepository residents = mock(ResidentRepository.class);
    private final PopulationChangeRepository changes = mock(PopulationChangeRepository.class);
    private final ApartmentRepository apartments = mock(ApartmentRepository.class);
    private final HistoryRecordService history = mock(HistoryRecordService.class);

    private HouseholdService service() {
        return new HouseholdService(households, residents, mock(DonationRepository.class),
                mock(FeeCollectionRepository.class), changes, apartments, history);
    }

    private static Apartment apartment() {
        return Apartment.builder().id(7).code("CH-7").apartmentNumber("A-1").floor(1)
                .type("2PN").areaM2(60.0).build();
    }

    private static Household household(Integer id, HouseholdStatus status) {
        return Household.builder().id(id).householdCode("HH-1").apartmentNumber("A-1")
                .areaM2(60.0).address("1 Street").ownerName("Owner").phoneNumber("0909123456")
                .contactEmail("old@example.com").registrationDate(LocalDateTime.of(2020, 1, 1, 0, 0))
                .status(status).build();
    }

    private static Resident resident(Integer id, Household household, String name,
                                     LocalDate dob, boolean owner) {
        return Resident.builder().id(id).household(household).fullName(name).dateOfBirth(dob)
                .gender(Gender.MALE).idCardNumber("ID-" + id)
                .relationshipWithOwner(owner ? RelationshipType.OWNER : RelationshipType.CHILD)
                .isOwner(owner).build();
    }

    private static HouseholdRequest newHouseholdRequest(LocalDate moveIn) {
        return new HouseholdRequest(null, null, null, null, null, null, 7, null,
                "Nguyen Van An", LocalDate.of(1990, 1, 1), Gender.MALE, null, null,
                "0912345678", "an@example.com", moveIn, "chuyen den");
    }

    @Test
    void createFromEmptyApartmentCreatesHeadResidentAndMoveInChange() {
        when(apartments.findById(7)).thenReturn(Optional.of(apartment()));
        when(households.existsByApartmentIdAndStatus(7, HouseholdStatus.ACTIVE)).thenReturn(false);
        when(households.findAllByApartmentId(7)).thenReturn(List.of());
        when(households.save(any())).thenAnswer(inv -> {
            Household h = inv.getArgument(0);
            h.setId(3);
            return h;
        });
        when(residents.save(any())).thenAnswer(inv -> {
            Resident r = inv.getArgument(0);
            r.setId(11);
            return r;
        });

        var created = service().create(newHouseholdRequest(LocalDate.now()));

        assertEquals("A-1", created.apartmentNumber());
        assertEquals("Nguyen Van An", created.ownerName());
        ArgumentCaptor<Resident> head = ArgumentCaptor.forClass(Resident.class);
        verify(residents).save(head.capture());
        assertTrue(head.getValue().getIsOwner());
        assertEquals(RelationshipType.OWNER, head.getValue().getRelationshipWithOwner());

        ArgumentCaptor<PopulationChange> change = ArgumentCaptor.forClass(PopulationChange.class);
        verify(changes).save(change.capture());
        assertEquals(ChangeType.MOVE_IN, change.getValue().getChangeType());
        assertTrue(change.getValue().getIsApproved());
        assertEquals("chuyen den", change.getValue().getReason());
        assertEquals(3, change.getValue().getHousehold().getId());
        verify(history).recordAction(eq("Household"), eq(3), eq("CREATE"), any());
    }

    @Test
    void createRejectsApartmentThatAlreadyHasAnActiveHousehold() {
        when(apartments.findById(7)).thenReturn(Optional.of(apartment()));
        when(households.existsByApartmentIdAndStatus(7, HouseholdStatus.ACTIVE)).thenReturn(true);

        var ex = assertThrows(InvalidRequestException.class,
                () -> service().create(newHouseholdRequest(LocalDate.now())));
        assertEquals("Apartment already has an active household", ex.getMessage());
    }

    @Test
    void createRequiresMoveInReason() {
        when(apartments.findById(7)).thenReturn(Optional.of(apartment()));
        when(households.findAllByApartmentId(7)).thenReturn(List.of());
        HouseholdRequest request = new HouseholdRequest(null, null, null, null, null, null, 7, null,
                "Nguyen Van An", LocalDate.of(1990, 1, 1), Gender.MALE, null, null,
                null, null, LocalDate.now(), "  ");

        var ex = assertThrows(InvalidRequestException.class, () -> service().create(request));
        assertEquals("Move-in reason cannot be empty", ex.getMessage());
    }

    @Test
    void updateOnlyChangesContactAndRecordsOldToNew() {
        Household household = household(3, HouseholdStatus.ACTIVE);
        when(households.findById(3)).thenReturn(Optional.of(household));
        when(households.save(any())).thenAnswer(inv -> inv.getArgument(0));

        service().update(3, new UpdateHouseholdContactRequest("0987654321", "new@example.com"));

        assertEquals("0987654321", household.getPhoneNumber());
        assertEquals("new@example.com", household.getContactEmail());
        verify(history).recordAction(eq("Household"), eq(3), eq("UPDATE"),
                eq("phoneNumber: 0909123456 -> 0987654321; email: old@example.com -> new@example.com"));
    }

    @Test
    void updateRejectsNoChangeAndEndedHousehold() {
        Household household = household(3, HouseholdStatus.ACTIVE);
        when(households.findById(3)).thenReturn(Optional.of(household));
        assertEquals("No changes to save", assertThrows(InvalidRequestException.class,
                () -> service().update(3, new UpdateHouseholdContactRequest("0909123456", "old@example.com")))
                .getMessage());

        Household ended = household(4, HouseholdStatus.ENDED);
        when(households.findById(4)).thenReturn(Optional.of(ended));
        assertEquals("Household has ended; ended households can only be viewed",
                assertThrows(InvalidRequestException.class,
                        () -> service().update(4, new UpdateHouseholdContactRequest("0987654321", null)))
                        .getMessage());
    }

    @Test
    void changeHeadRequiresAdultResidentAndSwitchesOwnerFlags() {
        Household household = household(3, HouseholdStatus.ACTIVE);
        Resident current = resident(1, household, "Old Head", LocalDate.of(1960, 1, 1), true);
        Resident child = resident(2, household, "Child", LocalDate.of(2012, 1, 1), false);
        Resident adult = resident(5, household, "Adult", LocalDate.of(1990, 1, 1), false);
        when(households.findById(3)).thenReturn(Optional.of(household));
        when(residents.findAllByHouseholdId(3)).thenReturn(List.of(current, child, adult));

        assertEquals("New head must be at least 18 years old",
                assertThrows(InvalidRequestException.class,
                        () -> service().changeHead(3, new ChangeHeadRequest(2))).getMessage());

        service().changeHead(3, new ChangeHeadRequest(5));

        assertFalse(current.getIsOwner());
        assertTrue(adult.getIsOwner());
        assertEquals(RelationshipType.OWNER, adult.getRelationshipWithOwner());
        verify(history).recordAction(eq("Household"), eq(3), eq("CHANGE_HEAD"),
                eq("head: Old Head -> Adult"));
    }

    @Test
    void endHouseholdWritesMoveOutOnlyForLivingMembers() {
        Household household = household(3, HouseholdStatus.ACTIVE);
        Resident alive = resident(1, household, "Alive", LocalDate.of(1990, 1, 1), true);
        Resident dead = resident(2, household, "Dead", LocalDate.of(1980, 1, 1), false);
        when(households.findById(3)).thenReturn(Optional.of(household));
        when(households.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(residents.findAllByHouseholdId(3)).thenReturn(List.of(alive, dead));
        when(changes.findAllByHouseholdId(3)).thenReturn(List.of());
        when(changes.findAllByResidentIdOrderByStartDateAscCreatedAtAsc(2)).thenReturn(List.of(
                PopulationChange.builder().id(9).resident(dead).household(household)
                        .changeType(ChangeType.DEATH).startDate(LocalDate.now().minusDays(1))
                        .isApproved(true).build()));

        service().endHousehold(3, new EndHouseholdRequest(LocalDate.now(), "chuyen di"));

        assertEquals(HouseholdStatus.ENDED, household.getStatus());
        ArgumentCaptor<PopulationChange> saved = ArgumentCaptor.forClass(PopulationChange.class);
        verify(changes, times(1)).save(saved.capture());
        assertEquals(ChangeType.MOVE_OUT, saved.getValue().getChangeType());
        assertEquals(alive.getId(), saved.getValue().getResident().getId());
        verify(history).recordAction(eq("Household"), eq(3), eq("END"), any());
    }

    @Test
    void endHouseholdRejectsDateBeforeLatestHouseholdChange() {
        Household household = household(3, HouseholdStatus.ACTIVE);
        when(households.findById(3)).thenReturn(Optional.of(household));
        when(residents.findAllByHouseholdId(3)).thenReturn(List.of());
        when(changes.findAllByHouseholdId(3)).thenReturn(List.of(
                PopulationChange.builder().id(4).household(household)
                        .changeType(ChangeType.MOVE_IN)
                        .startDate(LocalDate.now().minusDays(10)).isApproved(true).build()));

        var ex = assertThrows(InvalidRequestException.class, () -> service().endHousehold(3,
                new EndHouseholdRequest(LocalDate.now().minusDays(20), "chuyen di")));
        assertEquals("End date must not be before the latest population change of the household",
                ex.getMessage());
        verify(households, never()).save(any());
    }

    @Test
    void populationChangeRequiresValidTemporaryEndDate() {
        PopulationChangeService population = new PopulationChangeService(changes, residents, households, history);
        Household household = household(3, HouseholdStatus.ACTIVE);
        Resident resident = resident(1, household, "An", LocalDate.of(1990, 1, 1), false);
        when(residents.findById(1)).thenReturn(Optional.of(resident));
        when(changes.findAllByHouseholdId(3)).thenReturn(List.of());

        assertEquals("Temporary end date must be after the start date",
                assertThrows(InvalidRequestException.class, () -> population.create(
                        new PopulationChangeRequest(1, null, ChangeType.TEMPORARY_RESIDENCE,
                                LocalDate.now().minusDays(2), LocalDate.now().minusDays(3),
                                "tam tru", null, null))).getMessage());
        assertEquals("Temporary end date must be in the future",
                assertThrows(InvalidRequestException.class, () -> population.create(
                        new PopulationChangeRequest(1, null, ChangeType.TEMPORARY_RESIDENCE,
                                LocalDate.now().minusDays(2), LocalDate.now().minusDays(1),
                                "tam tru", null, null))).getMessage());
        assertEquals("Temporary period must not exceed 2 years per registration",
                assertThrows(InvalidRequestException.class, () -> population.create(
                        new PopulationChangeRequest(1, null, ChangeType.TEMPORARY_RESIDENCE,
                                LocalDate.now().minusDays(2), LocalDate.now().plusYears(3),
                                "tam tru", null, null))).getMessage());
    }

    @Test
    void temporaryStayFromOutsideDoesNotRequireExistingHouseholdAndEndsBackToMovedOut() {
        PopulationChangeService population = new PopulationChangeService(changes, residents, households, history);
        Household household = household(3, HouseholdStatus.ACTIVE);
        Resident outsider = resident(1, null, "Outsider", LocalDate.of(1990, 1, 1), false);
        when(residents.findById(1)).thenReturn(Optional.of(outsider));
        when(households.findById(3)).thenReturn(Optional.of(household));
        when(changes.findAllByHouseholdId(3)).thenReturn(List.of());
        when(changes.save(any())).thenAnswer(inv -> inv.getArgument(0));

        population.create(new PopulationChangeRequest(1, 3,
                ChangeType.TEMPORARY_RESIDENCE, LocalDate.now().minusDays(2),
                LocalDate.now().plusMonths(1), "tam tru", null, null));

        ArgumentCaptor<PopulationChange> captor = ArgumentCaptor.forClass(PopulationChange.class);
        verify(changes).save(captor.capture());
        assertTrue(captor.getValue().getFromOutsideHousehold());
        assertEquals(3, outsider.getHousehold().getId());

        PopulationChange open = PopulationChange.builder().id(21).resident(outsider)
                .household(household).changeType(ChangeType.TEMPORARY_RESIDENCE)
                .startDate(LocalDate.now().minusDays(2)).endDate(LocalDate.now().plusMonths(1))
                .fromOutsideHousehold(true).isApproved(true).build();
        when(changes.findAllByHouseholdId(3)).thenReturn(List.of(open));

        population.create(new PopulationChangeRequest(1, 3, ChangeType.END_TEMPORARY_RESIDENCE,
                LocalDate.now(), null, "ket thuc tam tru", null, null));

        assertNull(outsider.getHousehold());
    }

    @Test
    void birthChangeRequiresMatchingBirthDate() {
        PopulationChangeService population = new PopulationChangeService(changes, residents, households, history);
        Household household = household(3, HouseholdStatus.ACTIVE);
        Resident resident = resident(1, household, "Baby", LocalDate.of(2026, 6, 1), false);
        when(residents.findById(1)).thenReturn(Optional.of(resident));
        when(changes.findAllByHouseholdId(3)).thenReturn(List.of());

        assertEquals("Birth date must match the resident's date of birth",
                assertThrows(InvalidRequestException.class, () -> population.create(
                        new PopulationChangeRequest(1, null, ChangeType.BIRTH,
                                LocalDate.of(2026, 6, 2), null, "sinh", null, null))).getMessage());
    }
}
