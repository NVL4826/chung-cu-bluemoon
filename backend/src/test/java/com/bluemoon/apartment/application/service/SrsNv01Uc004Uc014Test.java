package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.response.Nv01Stats;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.ApartmentRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Đối chiếu SRS NV01/UC004 (thống kê nhân khẩu theo độ tuổi/giới tính/trạng thái cư trú trong
 * phạm vi đang/đã kết thúc cư trú/tất cả) và UC014 (thống kê căn hộ theo trạng thái/tầng/loại/
 * diện tích trên toàn bộ danh mục): thuần đọc, tỷ lệ một chữ số, đủ dòng giá trị cố định kể cả 0.
 */
class SrsNv01Uc004Uc014Test {

    private static class Fixture {
        final LocalDate today = LocalDate.now();
        final int year = today.getYear();

        final List<Resident> residents = new ArrayList<>();
        final List<PopulationChange> changes = new ArrayList<>();
        final List<Apartment> apartments = new ArrayList<>();
        final List<Household> households = new ArrayList<>();

        final Nv01StatisticsService service;

        Fixture() {
            Resident r1 = resident(1, year - 6, Gender.MALE);   // 6 tuổi, thường trú (MOVE_IN)
            Resident r2 = resident(2, year - 3, Gender.FEMALE); // 3 tuổi, không biến động -> thường trú
            Resident r3 = resident(3, year - 26, Gender.MALE);  // tạm vắng đang hiệu lực
            Resident r4 = resident(4, year - 66, Gender.FEMALE); // tạm trú đang hiệu lực
            Resident r5 = resident(5, year - 36, Gender.MALE);  // đã chuyển đi (MOVE_OUT)
            Resident r6 = resident(6, year - 76, Gender.FEMALE); // đã mất (DEATH)
            Resident r7 = resident(7, year - 16, Gender.OTHER);  // kết thúc tạm trú ngoài hộ -> đã chuyển đi

            change(r1, ChangeType.MOVE_IN, today.minusMonths(12), null, false);
            change(r3, ChangeType.TEMPORARY_ABSENCE, today.minusMonths(6), today.plusMonths(6), false);
            change(r4, ChangeType.TEMPORARY_RESIDENCE, today.minusMonths(6), today.plusMonths(6), false);
            change(r5, ChangeType.MOVE_OUT, today.minusMonths(3), null, false);
            change(r6, ChangeType.DEATH, today.minusMonths(2), null, false);
            change(r7, ChangeType.TEMPORARY_RESIDENCE, today.minusMonths(12), today.plusMonths(6), true);
            change(r7, ChangeType.END_TEMPORARY_RESIDENCE, today.minusMonths(1), null, true);

            Apartment a1 = apartment(11, "101", 1, "2PN", 49.9);
            Apartment a2 = apartment(12, "102", 1, "2PN", 50.0);
            Apartment a3 = apartment(13, "201", 2, "3PN", 120.0);
            apartment(14, "202", 2, null, 160.0);

            household(21, a2, HouseholdStatus.ACTIVE);
            household(22, a3, HouseholdStatus.ACTIVE);
            household(23, a1, HouseholdStatus.ENDED); // hộ đã kết thúc: căn vẫn trống

            ResidentRepository residentRepo = mock(ResidentRepository.class);
            when(residentRepo.findAll()).thenAnswer(inv -> residents);
            PopulationChangeRepository changeRepo = mock(PopulationChangeRepository.class);
            when(changeRepo.findAll()).thenAnswer(inv -> changes);
            ApartmentRepository apartmentRepo = mock(ApartmentRepository.class);
            when(apartmentRepo.findAll()).thenAnswer(inv -> apartments);
            HouseholdRepository householdRepo = mock(HouseholdRepository.class);
            when(householdRepo.findAll()).thenAnswer(inv -> households);

            this.service = new Nv01StatisticsService(residentRepo, changeRepo, apartmentRepo, householdRepo);
        }

        Resident resident(int id, int birthYear, Gender gender) {
            Resident r = Resident.builder().id(id).household(Household.builder().id(100 + id).build())
                    .fullName("Cu dan " + id).dateOfBirth(LocalDate.of(birthYear, 1, 1))
                    .gender(gender).relationshipWithOwner(com.bluemoon.apartment.domain.vocabulary.RelationshipType.OWNER)
                    .isOwner(true).build();
            residents.add(r);
            return r;
        }

        void change(Resident resident, ChangeType type, LocalDate start, LocalDate end, boolean fromOutside) {
            changes.add(PopulationChange.builder().resident(resident).household(resident.getHousehold())
                    .changeType(type).startDate(start).endDate(end).isApproved(true)
                    .fromOutsideHousehold(fromOutside).build());
        }

        Apartment apartment(int id, String number, Integer floor, String type, double area) {
            Apartment a = Apartment.builder().id(id).code("CH-" + id).apartmentNumber(number)
                    .floor(floor).type(type).areaM2(area).build();
            apartments.add(a);
            return a;
        }

        void household(int id, Apartment apartment, HouseholdStatus status) {
            households.add(Household.builder().id(id).householdCode("HH" + id)
                    .apartmentNumber(apartment.getApartmentNumber()).apartment(apartment)
                    .status(status).build());
        }
    }

    private static Nv01Stats.Row row(Nv01Stats.ResidentStatsView view, String value) {
        return view.rows().stream().filter(r -> r.value().equals(value)).findFirst().orElseThrow();
    }

    private static Nv01Stats.Row apartmentRow(Nv01Stats.ApartmentStatsView view, String value) {
        return view.rows().stream().filter(r -> r.value().equals(value)).findFirst().orElseThrow();
    }

    @Test
    void residentAgeDefaultsToResidingScopeWithAllBuckets() {
        Fixture f = new Fixture();
        var view = f.service.residentStats(null, null);

        assertEquals("AGE", view.criterion());
        assertEquals("RESIDING", view.scope());
        assertEquals(4, view.total()); // chỉ gồm đang cư trú, 1 người mỗi nhóm tuổi
        assertEquals(1, row(view, "AGE_0_5").count());
        assertEquals(1, row(view, "AGE_6_17").count());
        assertEquals(1, row(view, "AGE_18_59").count());
        assertEquals(1, row(view, "AGE_60_PLUS").count());
        assertEquals(25.0, row(view, "AGE_0_5").percentage());
        assertTrue(view.viewedAt().matches("\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}"));
    }

    @Test
    void residentGenderKeepsZeroValueRows() {
        Fixture f = new Fixture();
        var view = f.service.residentStats("gender", "RESIDING");

        assertEquals(4, view.total());
        assertEquals(2, row(view, "MALE").count());
        assertEquals(2, row(view, "FEMALE").count());
        assertEquals(0, row(view, "OTHER").count());
        assertEquals(0.0, row(view, "OTHER").percentage());
    }

    @Test
    void residentStatusSplitsEndedIntoMovedOutAndDeceased() {
        Fixture f = new Fixture();

        var all = f.service.residentStats("RESIDENCY_STATUS", "ALL");
        assertEquals(7, all.total());
        assertEquals(2, row(all, "PERMANENT").count());
        assertEquals(1, row(all, "TEMPORARY_RESIDENCE").count());
        assertEquals(1, row(all, "TEMPORARY_ABSENCE").count());
        assertEquals(2, row(all, "MOVED_OUT").count()); // MOVE_OUT + kết thúc tạm trú ngoài hộ
        assertEquals(1, row(all, "DECEASED").count());

        var ended = f.service.residentStats("RESIDENCY_STATUS", "ENDED");
        assertEquals(3, ended.total());
        assertEquals(2, ended.rows().size());
        assertEquals(66.7, row(ended, "MOVED_OUT").percentage());
        assertEquals(33.3, row(ended, "DECEASED").percentage());
    }

    @Test
    void residentAgeOutsideResidingScopeIsRejected() {
        Fixture f = new Fixture();
        assertEquals("Age criterion only applies to the residing scope",
                assertThrows(InvalidRequestException.class,
                        () -> f.service.residentStats("AGE", "ENDED")).getMessage());
        assertThrows(InvalidRequestException.class, () -> f.service.residentStats("AGE", "ALL"));
        assertThrows(InvalidRequestException.class, () -> f.service.residentStats("NOPE", null));
        assertThrows(InvalidRequestException.class, () -> f.service.residentStats(null, "NOPE"));
    }

    @Test
    void residentEmptyScopeReturnsZeroTableWithBlankPercentages() {
        Fixture f = new Fixture();
        f.residents.clear();
        f.changes.clear();

        var view = f.service.residentStats("GENDER", "RESIDING");
        assertEquals(0, view.total());
        assertEquals(3, view.rows().size());
        assertTrue(view.rows().stream().allMatch(r -> r.count() == 0 && r.percentage() == null));
    }

    @Test
    void apartmentStatusDefaultsAndDerivesOccupiedFromActiveHouseholds() {
        Fixture f = new Fixture();
        var view = f.service.apartmentStats(null);

        assertEquals("STATUS", view.criterion());
        assertEquals(4, view.total());
        assertEquals(2, apartmentRow(view, "EMPTY").count()); // hộ ENDED ở a1 không làm căn đang ở
        assertEquals(2, apartmentRow(view, "OCCUPIED").count());
        assertEquals(50.0, apartmentRow(view, "EMPTY").percentage());
    }

    @Test
    void apartmentFloorTypeAndAreaCriteria() {
        Fixture f = new Fixture();

        var floor = f.service.apartmentStats("FLOOR");
        assertEquals(List.of("1", "2"), floor.rows().stream().map(Nv01Stats.Row::value).toList());
        assertEquals(2, apartmentRow(floor, "1").count());
        assertEquals(2, apartmentRow(floor, "2").count());

        var type = f.service.apartmentStats("TYPE");
        assertEquals(2, apartmentRow(type, "2PN").count());
        assertEquals(1, apartmentRow(type, "3PN").count());
        assertEquals(1, apartmentRow(type, "UNKNOWN").count());

        var area = f.service.apartmentStats("AREA");
        assertEquals(4, area.rows().size());
        assertEquals(1, apartmentRow(area, "UNDER_50").count());          // 49,9 thuộc dưới 50
        assertEquals(1, apartmentRow(area, "FROM_50_TO_UNDER_100").count()); // đúng 50 thuộc khoảng trên
        assertEquals(1, apartmentRow(area, "FROM_100_TO_UNDER_150").count());
        assertEquals(1, apartmentRow(area, "FROM_150").count());
    }

    @Test
    void apartmentEmptyCatalogAndUnknownCriterion() {
        Fixture f = new Fixture();
        f.apartments.clear();

        var view = f.service.apartmentStats("STATUS");
        assertTrue(view.empty());
        assertEquals(0, view.total());
        assertTrue(view.rows().isEmpty());

        assertThrows(InvalidRequestException.class, () -> f.service.apartmentStats("NOPE"));
    }
}
