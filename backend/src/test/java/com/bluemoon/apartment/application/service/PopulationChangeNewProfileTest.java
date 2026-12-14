package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.PopulationChangeRequest;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** UC009 luồng 4b/4d/4h: ghi biến động Sinh/Chuyển đến bằng hồ sơ mới (chưa có residentId). */
class PopulationChangeNewProfileTest {

    private Household household() {
        return Household.builder().id(2).householdCode("HH01").apartmentNumber("101")
                .areaM2(60.0).address("1 Street").ownerName("Owner").phoneNumber("0909123456")
                .status(HouseholdStatus.ACTIVE)
                .registrationDate(java.time.LocalDateTime.of(2020, 1, 1, 0, 0)).build();
    }

    @Test
    void birthCreatesNewResidentProfileInHousehold() {
        PopulationChangeRepository changes = mock(PopulationChangeRepository.class);
        ResidentRepository residents = mock(ResidentRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        PopulationChangeService service = new PopulationChangeService(changes, residents, households,
                mock(HistoryRecordService.class));

        when(households.findById(2)).thenReturn(Optional.of(household()));
        when(residents.save(any())).thenAnswer(inv -> {
            Resident r = inv.getArgument(0);
            r.setId(50);
            return r;
        });
        when(changes.findAllByHouseholdId(2)).thenReturn(List.of());
        when(changes.save(any())).thenAnswer(inv -> {
            PopulationChange c = inv.getArgument(0);
            c.setId(60);
            return c;
        });

        var created = service.create(new PopulationChangeRequest(
                null, 2, ChangeType.BIRTH, LocalDate.of(2026, 2, 1), null, "Born at home",
                null, null, null, null, null,
                "Baby An", LocalDate.of(2026, 2, 1), Gender.FEMALE, "0901234567", "baby@example.com"));

        assertEquals(50, created.residentId());
        assertEquals(ChangeType.BIRTH, created.changeType());
        ArgumentCaptor<Resident> captor = ArgumentCaptor.forClass(Resident.class);
        verify(residents).save(captor.capture());
        assertEquals("Baby An", captor.getValue().getFullName());
        assertEquals(2, captor.getValue().getHousehold().getId());
    }

    @Test
    void newProfileRejectedForMoveOut() {
        PopulationChangeRepository changes = mock(PopulationChangeRepository.class);
        ResidentRepository residents = mock(ResidentRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        PopulationChangeService service = new PopulationChangeService(changes, residents, households,
                mock(HistoryRecordService.class));
        when(households.findById(2)).thenReturn(Optional.of(household()));

        var request = new PopulationChangeRequest(
                null, 2, ChangeType.MOVE_OUT, LocalDate.of(2026, 2, 1), null, "Left",
                null, null, null, null, null,
                "Someone", LocalDate.of(1990, 1, 1), Gender.MALE, null, null);

        assertThrows(InvalidRequestException.class, () -> service.create(request));
    }
}
