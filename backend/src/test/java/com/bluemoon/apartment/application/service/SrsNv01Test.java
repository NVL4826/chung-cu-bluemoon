package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ApartmentRequest;
import com.bluemoon.apartment.api.request.EndOwnershipRequest;
import com.bluemoon.apartment.api.request.OwnershipRequest;
import com.bluemoon.apartment.api.request.ReplaceOwnershipRequest;
import com.bluemoon.apartment.api.request.ResidentRequest;
import com.bluemoon.apartment.common.error.DuplicateDataException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.validation.ContactValidator;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Ownership;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.ApartmentRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.OwnershipRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.OwnerType;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import com.bluemoon.apartment.domain.vocabulary.ResidencyStatus;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Đối chiếu SRS NV01: liên lạc 9-11 số/email, suy trạng thái cư trú, căn hộ/chủ sở hữu (UC003, UC009-013). */
class SrsNv01Test {

    // ---------- ContactValidator (UC003/UC012) ----------

    @Test
    void individualPhoneAccepts9To11DigitsAfterTrim() {
        assertEquals("0909123456", ContactValidator.normalizeIndividualPhone(" 0909123456 "));
        assertEquals("912345678", ContactValidator.normalizeIndividualPhone("912345678"));
        assertEquals("09091234567", ContactValidator.normalizeIndividualPhone("09091234567"));
        assertEquals(null, ContactValidator.normalizeIndividualPhone(" "));
        assertThrows(InvalidRequestException.class, () -> ContactValidator.normalizeIndividualPhone("0909"));
        assertThrows(InvalidRequestException.class, () -> ContactValidator.normalizeIndividualPhone("090912345678"));
        assertThrows(InvalidRequestException.class, () -> ContactValidator.normalizeIndividualPhone("09a9123456"));
    }

    @Test
    void organizationPhoneAllowsLeadingPlusUpTo19Digits() {
        assertEquals("+842412345678", ContactValidator.normalizeOrganizationPhone("+842412345678"));
        assertThrows(InvalidRequestException.class,
                () -> ContactValidator.normalizeOrganizationPhone("12345678901234567890"));
    }

    @Test
    void emailIsLowercasedTrimmedAndCapped() {
        assertEquals("an.nguyen@example.com", ContactValidator.normalizeEmail("  An.Nguyen@Example.COM "));
        assertThrows(InvalidRequestException.class,
                () -> ContactValidator.normalizeEmail("a".repeat(65) + "@example.com"));
        assertThrows(InvalidRequestException.class,
                () -> ContactValidator.normalizeEmail("not-an-email"));
    }

    // ---------- Residency derivation (UC001/UC009) ----------

    private PopulationChange change(ChangeType type, LocalDate start, LocalDate end) {
        return PopulationChange.builder().changeType(type).startDate(start).endDate(end).build();
    }

    @Test
    void derivesPermanentFromMoveInAndEndedFromMoveOut() {
        assertEquals(ResidencyStatus.PERMANENT,
                ResidencyService.derive(List.of(change(ChangeType.MOVE_IN, LocalDate.of(2026, 1, 1), null)),
                        LocalDate.of(2026, 6, 1)));
        assertEquals(ResidencyStatus.ENDED,
                ResidencyService.derive(List.of(
                                change(ChangeType.MOVE_IN, LocalDate.of(2026, 1, 1), null),
                                change(ChangeType.MOVE_OUT, LocalDate.of(2026, 5, 1), null)),
                        LocalDate.of(2026, 6, 1)));
    }

    @Test
    void temporaryAbsenceAutoEndsToPermanentAfterExpectedEnd() {
        var absence = change(ChangeType.TEMPORARY_ABSENCE, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 3, 1));
        assertEquals(ResidencyStatus.TEMPORARY_ABSENCE,
                ResidencyService.derive(List.of(absence), LocalDate.of(2026, 2, 1)));
        assertEquals(ResidencyStatus.PERMANENT,
                ResidencyService.derive(List.of(absence), LocalDate.of(2026, 3, 2)));
    }

    @Test
    void endingTemporaryResidenceFromOutsideEndsResidency() {
        var temp = change(ChangeType.TEMPORARY_RESIDENCE, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31));
        assertEquals(ResidencyStatus.TEMPORARY_RESIDENCE,
                ResidencyService.derive(List.of(temp), LocalDate.of(2026, 6, 1)));
        var endOutside = change(ChangeType.END_TEMPORARY_RESIDENCE, LocalDate.of(2026, 6, 1), null);
        endOutside.setFromOutsideHousehold(true);
        assertEquals(ResidencyStatus.ENDED,
                ResidencyService.derive(List.of(temp, endOutside), LocalDate.of(2026, 6, 2)));
        var endInside = change(ChangeType.END_TEMPORARY_RESIDENCE, LocalDate.of(2026, 6, 1), null);
        endInside.setFromOutsideHousehold(false);
        assertEquals(ResidencyStatus.PERMANENT,
                ResidencyService.derive(List.of(temp, endInside), LocalDate.of(2026, 6, 2)));
    }

    // ---------- Apartment / ownership (UC012/UC013) ----------

    private ApartmentService apartmentService(ApartmentRepository apartments, OwnershipRepository ownerships) {
        HouseholdRepository households = mock(HouseholdRepository.class);
        when(households.existsByApartmentIdAndStatus(any(), any())).thenReturn(false);
        return new ApartmentService(apartments, ownerships, households);
    }

    @Test
    void createApartmentGeneratesCodeAndRejectsDuplicateNumberAndOversizeArea() {
        ApartmentRepository apartments = mock(ApartmentRepository.class);
        OwnershipRepository ownerships = mock(OwnershipRepository.class);
        when(ownerships.findAllByApartmentIdAndEndDateIsNull(any())).thenReturn(List.of());
        when(ownerships.findAllByApartmentIdOrderByStartDateDesc(any())).thenReturn(List.of());
        when(apartments.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(apartments.existsByApartmentNumberIgnoreCase("A-101")).thenReturn(false);
        ApartmentService service = apartmentService(apartments, ownerships);

        var created = service.create(new ApartmentRequest(" A-101 ", 1, "Studio", 45.0));
        assertEquals("A-101", created.apartmentNumber());
        assertTrue(created.code().startsWith("CH-"));

        when(apartments.existsByApartmentNumberIgnoreCase("A-101")).thenReturn(true);
        assertThrows(DuplicateDataException.class,
                () -> service.create(new ApartmentRequest("A-101", 1, "Studio", 45.0)));
        assertThrows(InvalidRequestException.class,
                () -> service.create(new ApartmentRequest("B-202", 2, "Loft", 1000.01)));
    }

    @Test
    void cannotEndOnlyActiveOwnershipButReplaceClosesOldPeriod() {
        ApartmentRepository apartments = mock(ApartmentRepository.class);
        OwnershipRepository ownerships = mock(OwnershipRepository.class);
        Apartment apartment = Apartment.builder().id(7).code("CH-1").apartmentNumber("A-101")
                .areaM2(45.0).build();
        Ownership old = Ownership.builder().id(3).apartment(apartment).ownerType(OwnerType.INDIVIDUAL)
                .name("An").startDate(LocalDate.of(2026, 1, 1)).build();
        when(apartments.findById(7)).thenReturn(Optional.of(apartment));
        when(ownerships.findById(3)).thenReturn(Optional.of(old));
        when(ownerships.countByApartmentIdAndEndDateIsNull(7)).thenReturn(1L);
        when(ownerships.findAllByApartmentIdAndEndDateIsNull(7)).thenReturn(List.of(old));
        when(ownerships.save(any())).thenAnswer(inv -> inv.getArgument(0));
        ApartmentService service = apartmentService(apartments, ownerships);

        assertThrows(InvalidRequestException.class, () -> service.endOwnership(7, 3,
                new EndOwnershipRequest(LocalDate.of(2026, 6, 1), "sold")));

        var replacement = service.replaceOwnership(7, 3, new ReplaceOwnershipRequest(
                OwnerType.ORGANIZATION, "Cong ty B", "+842412345678", null,
                LocalDate.of(2026, 6, 1), "sold"));
        assertEquals(LocalDate.of(2026, 5, 31), old.getEndDate());
        assertEquals(LocalDate.of(2026, 6, 1), replacement.startDate());
        assertEquals("+842412345678", replacement.phoneNumber());
    }

    @Test
    void addOwnershipValidatesPhoneByOwnerType() {
        ApartmentRepository apartments = mock(ApartmentRepository.class);
        OwnershipRepository ownerships = mock(OwnershipRepository.class);
        Apartment apartment = Apartment.builder().id(7).code("CH-1").apartmentNumber("A-101")
                .areaM2(45.0).build();
        when(apartments.findById(7)).thenReturn(Optional.of(apartment));
        when(ownerships.findAllByApartmentIdAndEndDateIsNull(7)).thenReturn(List.of());
        when(ownerships.save(any())).thenAnswer(inv -> inv.getArgument(0));
        ApartmentService service = apartmentService(apartments, ownerships);

        assertThrows(InvalidRequestException.class, () -> service.addOwnership(7, new OwnershipRequest(
                OwnerType.INDIVIDUAL, "An", "+84909123456", null, LocalDate.of(2026, 1, 1))));
        var ok = service.addOwnership(7, new OwnershipRequest(
                OwnerType.INDIVIDUAL, "An", "0909123456", "AN@EXAMPLE.COM", LocalDate.of(2026, 1, 1)));
        assertEquals("an@example.com", ok.email());
    }

    // ---------- Resident update (UC003) ----------

    private Resident residentFixture() {
        Household household = Household.builder().id(7).householdCode("H-7")
                .apartmentNumber("A-101").areaM2(45.0).address("addr")
                .ownerName("Nguyen An").phoneNumber("0909123456").build();
        return Resident.builder().id(3).household(household)
                .fullName("Nguyen An").dateOfBirth(LocalDate.of(1990, 1, 1))
                .gender(Gender.MALE).idCardNumber("012345678901")
                .relationshipWithOwner(RelationshipType.OWNER).isOwner(true)
                .phoneNumber("0909123456").email("an@example.com").build();
    }

    private ResidentRequest residentRequest(String fullName, LocalDate dob, Gender gender,
                                            String idCard, RelationshipType relationship, boolean owner,
                                            String phone, String email) {
        return new ResidentRequest(7, fullName, dob, gender, idCard, relationship, owner, phone, email);
    }

    private ResidentService residentService(ResidentRepository residents, HistoryRecordService history) {
        return new ResidentService(residents, mock(HouseholdRepository.class),
                mock(PopulationChangeRepository.class), history);
    }

    @Test
    void updateResidentRejectsImmutableIdCardHouseholdRoleAndOwner() {
        ResidentRepository residents = mock(ResidentRepository.class);
        Resident resident = residentFixture();
        when(residents.findById(3)).thenReturn(Optional.of(resident));
        ResidentService service = residentService(residents, mock(HistoryRecordService.class));

        assertThrows(InvalidRequestException.class, () -> service.update(3, residentRequest(
                "Nguyen An", LocalDate.of(1990, 1, 1), Gender.MALE, "999",
                RelationshipType.OWNER, true, "0909123456", "an@example.com")));
        assertThrows(InvalidRequestException.class, () -> service.update(3, residentRequest(
                "Nguyen An", LocalDate.of(1990, 1, 1), Gender.MALE, "012345678901",
                RelationshipType.SPOUSE, true, "0909123456", "an@example.com")));
        assertThrows(InvalidRequestException.class, () -> service.update(3, residentRequest(
                "Nguyen An", LocalDate.of(1990, 1, 1), Gender.MALE, "012345678901",
                RelationshipType.OWNER, false, "0909123456", "an@example.com")));
    }

    @Test
    void updateResidentRejectsInvalidBirthYearAndNoChange() {
        ResidentRepository residents = mock(ResidentRepository.class);
        Resident resident = residentFixture();
        when(residents.findById(3)).thenReturn(Optional.of(resident));
        HistoryRecordService history = mock(HistoryRecordService.class);
        ResidentService service = residentService(residents, history);

        assertThrows(InvalidRequestException.class, () -> service.update(3, residentRequest(
                "Nguyen An", LocalDate.of(1899, 12, 31), Gender.MALE, "012345678901",
                RelationshipType.OWNER, true, "0909123456", "an@example.com")));

        assertThrows(InvalidRequestException.class, () -> service.update(3, residentRequest(
                "  Nguyen An  ", LocalDate.of(1990, 1, 1), Gender.MALE, "012345678901",
                RelationshipType.OWNER, true, " 0909123456 ", " AN@EXAMPLE.COM ")));
        verify(residents, never()).save(any());
        verify(history, never()).recordAction(any(String.class), any(Integer.class), any(String.class), any(String.class));
    }

    @Test
    void updateResidentTrimsNameNormalizesContactAndRecordsOldToNew() {
        ResidentRepository residents = mock(ResidentRepository.class);
        Resident resident = residentFixture();
        when(residents.findById(3)).thenReturn(Optional.of(resident));
        when(residents.save(any())).thenAnswer(inv -> inv.getArgument(0));
        HistoryRecordService history = mock(HistoryRecordService.class);
        ResidentService service = residentService(residents, history);

        var response = service.update(3, residentRequest(
                "  Tran Binh  ", LocalDate.of(1992, 2, 2), Gender.FEMALE, "012345678901",
                RelationshipType.OWNER, true, " 0912345678 ", " BINH@EXAMPLE.COM "));

        assertEquals("Tran Binh", response.fullName());
        assertEquals("0912345678", response.phoneNumber());
        assertEquals("binh@example.com", response.email());
        assertEquals(LocalDate.of(1992, 2, 2), response.dateOfBirth());
        verify(history).recordAction(eq("Resident"), eq(3), eq("UPDATE"), contains("fullName"));
    }
}
