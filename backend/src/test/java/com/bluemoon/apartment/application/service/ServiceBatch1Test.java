package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.FeeTypeRequest;
import com.bluemoon.apartment.api.request.HouseholdRequest;
import com.bluemoon.apartment.api.request.PopulationChangeRequest;
import com.bluemoon.apartment.api.request.ResidentRequest;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.HistoryRecord;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.ApartmentRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.FeeTypeRepository;
import com.bluemoon.apartment.domain.repository.HistoryRecordRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;
import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ServiceBatch1Test {

    private static Household household(int id, String code) {
        return Household.builder().id(id).householdCode(code).apartmentNumber("A-1")
                .areaM2(60.0).address("1 Street").ownerName("Owner").phoneNumber("0909123456")
                .registrationDate(java.time.LocalDateTime.of(2020, 1, 1, 0, 0)).build();
    }

    private static Resident resident(int id, Household household, boolean owner) {
        return Resident.builder().id(id).household(household).fullName("An")
                .dateOfBirth(LocalDate.of(1990, 1, 1)).gender(Gender.MALE).idCardNumber("ID-" + id)
                .relationshipWithOwner(owner ? RelationshipType.OWNER : RelationshipType.CHILD)
                .isOwner(owner).build();
    }

    private static ResidentRequest residentRequest(Integer householdId, boolean owner, RelationshipType relation) {
        return new ResidentRequest(householdId, "An", LocalDate.of(1990, 1, 1), Gender.MALE,
                "ID-NEW", relation, owner, null, null);
    }

    // ---------- FeeType ----------

    @Test
    void feeTypeCreateRejectsDuplicateNameAndRecordsHistory() {
        FeeTypeRepository feeTypes = mock(FeeTypeRepository.class);
        FeeCollectionRepository collections = mock(FeeCollectionRepository.class);
        HistoryRecordService history = mock(HistoryRecordService.class);
        FeeTypeService service = new FeeTypeService(feeTypes, collections, history);
        FeeTypeRequest request = new FeeTypeRequest("Water", "desc", FeeCalculationType.PER_AREA);

        when(feeTypes.findByNameIgnoreCaseAndActiveTrue("Water"))
                .thenReturn(Optional.of(FeeType.builder().name("Water").build()));
        var duplicate = assertThrows(InvalidRequestException.class, () -> service.create(request));
        assertEquals("Fee type with name Water already exists", duplicate.getMessage());

        when(feeTypes.findByNameIgnoreCaseAndActiveTrue("Water")).thenReturn(Optional.empty());
        when(feeTypes.save(any())).thenAnswer(inv -> {
            FeeType entity = inv.getArgument(0);
            entity.setId(7);
            return entity;
        });
        var created = service.create(request);
        assertEquals(7, created.id());
        assertEquals("system", created.createdBy());
        verify(history).recordAction(org.mockito.ArgumentMatchers.eq("FeeType"),
                org.mockito.ArgumentMatchers.eq(7), org.mockito.ArgumentMatchers.eq("CREATE"),
                org.mockito.ArgumentMatchers.contains("name: -> Water"));
    }

    @Test
    void feeTypeDeleteBlockedWhenInUseAndLookupMisses() {
        FeeTypeRepository feeTypes = mock(FeeTypeRepository.class);
        FeeCollectionRepository collections = mock(FeeCollectionRepository.class);
        FeeTypeService service = new FeeTypeService(feeTypes, collections, mock(HistoryRecordService.class));

        when(feeTypes.findById(3)).thenReturn(Optional.of(FeeType.builder().id(3).name("X").build()));
        when(collections.findAllByFeeTypeId(3)).thenReturn(List.of(FeeCollection.builder().id(1).build()));
        var blocked = assertThrows(InvalidRequestException.class, () -> service.delete(3));
        assertEquals("Cannot delete fee type as it is used in fee collections", blocked.getMessage());

        when(feeTypes.findById(99)).thenReturn(Optional.empty());
        var missing = assertThrows(EntityNotFoundException.class, () -> service.getById(99));
        assertEquals("Fee type not found with id: 99", missing.getMessage());
        assertEquals(404, missing.getStatus().value());
    }

    // ---------- History ----------

    @Test
    void historyRecordsActorAndDetailsAndPropagatesStorageFailure() {
        HistoryRecordRepository repo = mock(HistoryRecordRepository.class);
        HistoryRecordService service = new HistoryRecordService(repo);

        assertEquals("Entity type cannot be empty",
                assertThrows(InvalidRequestException.class, () -> service.recordAction("", 1, "CREATE")).getMessage());
        assertEquals("Entity ID cannot be null",
                assertThrows(InvalidRequestException.class, () -> service.recordAction("Household", (Integer) null, "CREATE")).getMessage());
        assertEquals("Action type cannot be empty",
                assertThrows(InvalidRequestException.class, () -> service.recordAction("Household", 1, " ")).getMessage());

        when(repo.save(any())).thenAnswer(inv -> inv.getArgument(0));
        service.recordAction("Resident", 3, "UPDATE", "fullName: A -> B");
        ArgumentCaptor<HistoryRecord> captor = ArgumentCaptor.forClass(HistoryRecord.class);
        verify(repo).save(captor.capture());
        assertEquals("system", captor.getValue().getPerformedBy());
        assertEquals("fullName: A -> B", captor.getValue().getDetails());

        when(repo.save(any())).thenThrow(new RuntimeException("db down"));
        assertThrows(RuntimeException.class,
                () -> service.recordAction("Household", 1, "CREATE")); // must fail with the operation
    }

    // ---------- Household ----------

    private HouseholdService householdService(HouseholdRepository households, ResidentRepository residents) {
        return new HouseholdService(households, residents, mock(DonationRepository.class),
                mock(FeeCollectionRepository.class), mock(PopulationChangeRepository.class),
                mock(ApartmentRepository.class), mock(HistoryRecordService.class));
    }

    @Test
    void householdCreateGeneratesCodeAndRejectsDuplicate() {
        HouseholdRepository households = mock(HouseholdRepository.class);
        ResidentRepository residents = mock(ResidentRepository.class);
        HouseholdService service = householdService(households, residents);
        HouseholdRequest request = new HouseholdRequest("", "A-1", 60.0, "1 Street", "Owner", "0909123456");

        when(households.save(any())).thenAnswer(inv -> {
            Household entity = inv.getArgument(0);
            entity.setId(5);
            return entity;
        });
        var created = service.create(request);
        assertTrue(created.householdCode().startsWith("HH-"));
        assertEquals(11, created.householdCode().length());
        assertEquals(0, created.residentCount());

        when(households.findByHouseholdCode("HH01")).thenReturn(Optional.of(household(9, "HH01")));
        var duplicate = assertThrows(InvalidRequestException.class, () -> service.create(
                new HouseholdRequest("HH01", "A-1", 60.0, "1 Street", "Owner", "0909123456")));
        assertEquals("Household code already exists", duplicate.getMessage());
    }

    @Test
    void householdDeleteBlockedWithResidentsAndSearchBlankIsEmpty() {
        HouseholdRepository households = mock(HouseholdRepository.class);
        ResidentRepository residents = mock(ResidentRepository.class);
        HouseholdService service = householdService(households, residents);

        when(households.findById(3)).thenReturn(Optional.of(household(3, "HH03")));
        when(residents.findAllByHouseholdId(3)).thenReturn(List.of(resident(1, household(3, "HH03"), false)));
        var blocked = assertThrows(InvalidRequestException.class, () -> service.delete(3));
        assertEquals("Cannot delete household with residents", blocked.getMessage());

        assertTrue(service.search("   ").isEmpty());
        assertTrue(service.search(null).isEmpty());
    }

    // ---------- Resident ----------

    @Test
    void residentOwnerRules() {
        ResidentRepository residents = mock(ResidentRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        ResidentService service = new ResidentService(residents, households,
                mock(PopulationChangeRepository.class), mock(HistoryRecordService.class));
        when(households.findById(1)).thenReturn(Optional.of(household(1, "HH01")));
        when(residents.findByIdCardNumber("ID-NEW")).thenReturn(Optional.empty());

        var wrongRelation = assertThrows(InvalidRequestException.class,
                () -> service.create(residentRequest(1, true, RelationshipType.CHILD)));
        assertEquals("Owner must have relationship type OWNER", wrongRelation.getMessage());

        when(residents.findAllByHouseholdId(1)).thenReturn(List.of(resident(2, household(1, "HH01"), true)));
        var secondOwner = assertThrows(InvalidRequestException.class,
                () -> service.create(residentRequest(1, true, RelationshipType.OWNER)));
        assertEquals("This household already has an owner", secondOwner.getMessage());
    }

    @Test
    void residentDuplicateIdCardAndOwnerDeleteGuards() {
        ResidentRepository residents = mock(ResidentRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        ResidentService service = new ResidentService(residents, households,
                mock(PopulationChangeRepository.class), mock(HistoryRecordService.class));
        when(households.findById(1)).thenReturn(Optional.of(household(1, "HH01")));
        when(residents.findByIdCardNumber("ID-NEW")).thenReturn(Optional.of(resident(8, household(1, "HH01"), false)));

        var duplicate = assertThrows(InvalidRequestException.class,
                () -> service.create(residentRequest(1, false, RelationshipType.CHILD)));
        assertEquals("Resident with this ID card number already exists", duplicate.getMessage());

        when(residents.findById(4)).thenReturn(Optional.of(resident(4, household(1, "HH01"), true)));
        var ownerDelete = assertThrows(InvalidRequestException.class, () -> service.delete(4));
        assertEquals("Cannot delete a resident who is the owner of a household", ownerDelete.getMessage());
    }

    // ---------- PopulationChange ----------

    @Test
    void populationChangeAppliesImmediatelyAndDerivesHousehold() {
        PopulationChangeRepository changes = mock(PopulationChangeRepository.class);
        ResidentRepository residents = mock(ResidentRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        PopulationChangeService service = new PopulationChangeService(changes, residents, households,
                mock(HistoryRecordService.class));

        Resident resident = resident(1, household(2, "HH02"), false);
        when(residents.findById(1)).thenReturn(Optional.of(resident));
        when(changes.findAllByHouseholdId(2)).thenReturn(List.of());
        when(changes.save(any())).thenAnswer(inv -> {
            PopulationChange entity = inv.getArgument(0);
            entity.setId(11);
            return entity;
        });

        var created = service.create(new PopulationChangeRequest(1, null, ChangeType.MOVE_IN,
                LocalDate.of(2026, 12, 1), null, "moving in", null, null));

        assertTrue(created.isApproved());
        assertEquals(2, created.householdId());
        assertEquals("HH02", created.householdCode());
    }

    @Test
    void populationChangeRequiresReasonAndRejectsFutureDate() {
        PopulationChangeRepository changes = mock(PopulationChangeRepository.class);
        ResidentRepository residents = mock(ResidentRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        PopulationChangeService service = new PopulationChangeService(changes, residents, households,
                mock(HistoryRecordService.class));

        Resident resident = resident(1, household(2, "HH02"), false);
        when(residents.findById(1)).thenReturn(Optional.of(resident));
        when(changes.findAllByHouseholdId(2)).thenReturn(List.of());

        assertEquals("Reason cannot be empty", assertThrows(InvalidRequestException.class,
                () -> service.create(new PopulationChangeRequest(1, null, ChangeType.MOVE_OUT,
                        LocalDate.of(2026, 12, 1), null, "  ", null, null))).getMessage());
        assertEquals("Effective date must not be in the future", assertThrows(InvalidRequestException.class,
                () -> service.create(new PopulationChangeRequest(1, null, ChangeType.MOVE_OUT,
                        LocalDate.now().plusDays(1), null, "late", null, null))).getMessage());
    }

    @Test
    void populationChangeRejectsInvertedDateRange() {
        PopulationChangeRepository changes = mock(PopulationChangeRepository.class);
        ResidentRepository residents = mock(ResidentRepository.class);
        PopulationChangeService service = new PopulationChangeService(changes, residents, mock(HouseholdRepository.class),
                mock(HistoryRecordService.class));
        when(residents.findById(1)).thenReturn(Optional.of(resident(1, household(2, "HH02"), false)));

        var ex = assertThrows(InvalidRequestException.class, () -> service.create(
                new PopulationChangeRequest(1, null, ChangeType.TEMPORARY_RESIDENCE,
                        LocalDate.of(2026, 12, 1), LocalDate.of(2026, 11, 1), "stay", null, null)));
        assertEquals("Temporary end date must be after the start date", ex.getMessage());
    }
}
