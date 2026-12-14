package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.HistoryRecord;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.entity.UtilityBill;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.entity.VehicleFeeConfig;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import com.bluemoon.apartment.domain.vocabulary.TicketType;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import com.bluemoon.apartment.domain.vocabulary.UtilityType;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.data.domain.PageRequest;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@DataJpaTest
class RepositorySliceTest {

    @Autowired
    private HouseholdRepository households;
    @Autowired
    private ResidentRepository residents;
    @Autowired
    private AppUserRepository users;
    @Autowired
    private FeeTypeRepository feeTypes;
    @Autowired
    private FeeCollectionRepository feeCollections;
    @Autowired
    private UtilityBillRepository utilityBills;
    @Autowired
    private VehicleRepository vehicles;
    @Autowired
    private VehicleFeeConfigRepository vehicleFeeConfigs;
    @Autowired
    private DonationCampaignRepository campaigns;
    @Autowired
    private DonationRepository donations;
    @Autowired
    private PopulationChangeRepository populationChanges;
    @Autowired
    private HistoryRecordRepository historyRecords;

    private Household saveHousehold(String code, String owner) {
        return households.save(Household.builder()
                .householdCode(code)
                .apartmentNumber("A-" + code)
                .areaM2(75.0)
                .address("1 Bluemoon Street")
                .ownerName(owner)
                .phoneNumber("0900000000")
                .registrationDate(LocalDateTime.now())
                .build());
    }

    @Test
    void householdSearchAndCodeLookup() {
        saveHousehold("HH01", "Nguyen Van A");
        saveHousehold("HH02", "Tran Thi B");

        assertEquals(1, households.searchByKeyword("nguyen").size());
        assertEquals(2, households.searchByKeyword("bluemoon street").size());
        assertTrue(households.findByHouseholdCode("HH02").isPresent());
        assertTrue(households.findByHouseholdCode("NOPE").isEmpty());
    }

    @Test
    void feeCollectionSumsSplitPaidAndExpected() {
        Household household = saveHousehold("HH10", "Le Van C");
        FeeType type = feeTypes.save(FeeType.builder()
                .name("Management fee").description("Monthly")
                .calculationType(com.bluemoon.apartment.domain.vocabulary.FeeCalculationType.PER_AREA)
                .active(true).build());
        YearMonth december = YearMonth.of(2026, 12);

        feeCollections.save(FeeCollection.builder().household(household).feeType(type)
                .yearMonth(december).amount(100.0).isPaid(true).createdBy("tester").build());
        Household otherHousehold = saveHousehold("HH11", "Bui H");
        feeCollections.save(FeeCollection.builder().household(otherHousehold).feeType(type)
                .yearMonth(december).amount(50.0).isPaid(false).createdBy("tester").build());

        assertEquals(100.0, feeCollections.sumCollectedAmountForMonth(december));
        assertEquals(150.0, feeCollections.sumExpectedAmountForMonth(december));
        assertEquals(0.0, feeCollections.sumExpectedAmountForMonth(YearMonth.of(2020, 1)));
        assertEquals(1, feeCollections.findAllByYearMonthAndIsPaid(december, true).size());
        assertEquals(2, feeCollections.findAllByYearMonthOrderByHouseholdIdAsc(
                december, PageRequest.of(0, 10)).getTotalElements());
    }

    @Test
    void utilityBillAndVehicleExistenceAndPaging() {
        Household household = saveHousehold("HH20", "Pham D");

        utilityBills.save(UtilityBill.builder().household(household).monthYear("2026-12")
                .type(UtilityType.ELECTRICITY).amount(200.0).isPaid(false).build());
        vehicles.save(Vehicle.builder().household(household).licensePlate("29A-11111")
                .type(VehicleType.MOTORBIKE).isActive(true).build());
        vehicles.save(Vehicle.builder().household(household).licensePlate("29A-22222")
                .type(VehicleType.CAR).isActive(true).build());

        assertTrue(utilityBills.existsByHouseholdIdAndTypeAndMonthYear(
                household.getId(), UtilityType.ELECTRICITY, "2026-12"));
        assertFalse(utilityBills.existsByHouseholdIdAndTypeAndMonthYear(
                household.getId(), UtilityType.WATER, "2026-12"));
        assertTrue(vehicles.existsByLicensePlate("29A-11111"));
        assertEquals(2, vehicles.findAllByHouseholdId(household.getId(), PageRequest.of(0, 1)).getTotalElements());
    }

    @Test
    void appUserLookups() {
        users.save(AppUser.builder().id("u1").username("alice").password("hash")
                .email("alice@example.com").name("Alice").resetCode("RC-1")
                .roles(Set.of(UserRole.ADMIN)).build());

        assertTrue(users.findByUsername("alice").isPresent());
        assertTrue(users.findByResetCode("RC-1").isPresent());
        assertTrue(users.existsByEmail("alice@example.com"));
        assertFalse(users.existsByUsername("bob"));
        assertEquals(1, users.findAllByUsernameContainingOrNameContainingOrEmailContaining(
                "ali", "ali", "ali").size());
    }

    @Test
    void donationTotalsAndActiveCampaigns() {
        Household household = saveHousehold("HH30", "Vo E");
        DonationCampaign open = campaigns.save(DonationCampaign.builder()
                .name("Open").description("ongoing").startDate(LocalDate.of(2026, 1, 1)).build());
        DonationCampaign ended = campaigns.save(DonationCampaign.builder()
                .name("Ended").description("past").startDate(LocalDate.of(2020, 1, 1))
                .endDate(LocalDate.of(2020, 2, 1)).build());

        donations.save(Donation.builder().household(household).donationCampaign(open)
                .amount(30.0).donationDate(LocalDate.of(2026, 12, 1)).build());
        donations.save(Donation.builder().household(household).donationCampaign(open)
                .amount(20.0).donationDate(LocalDate.of(2026, 12, 2)).build());

        assertEquals(50.0, donations.sumDonationsForCampaign(open.getId()));
        assertEquals(0.0, donations.sumDonationsForCampaign(ended.getId()));
        assertEquals(2, donations.findAllByDonationDateBetween(
                LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31)).size());
        var active = campaigns.loadActiveCampaigns();
        assertEquals(1, active.size());
        assertEquals("Open", active.get(0).getName());
    }

    @Test
    void residentHistoryPopulationAndVehicleConfig() {
        Household household = saveHousehold("HH40", "Dang F");
        Resident resident = residents.save(Resident.builder().household(household)
                .fullName("Dang G").dateOfBirth(LocalDate.of(1990, 5, 5))
                .gender(Gender.MALE).idCardNumber("001090000001")
                .relationshipWithOwner(RelationshipType.OWNER).isOwner(true).build());

        assertTrue(residents.findByIdCardNumber("001090000001").isPresent());
        assertEquals(1, residents.findAllByHouseholdId(household.getId()).size());

        populationChanges.save(PopulationChange.builder().resident(resident).household(household)
                .changeType(ChangeType.BIRTH).startDate(LocalDate.of(2026, 6, 1))
                .isApproved(true).build());
        assertEquals(1, populationChanges.findAllByResidentId(resident.getId()).size());

        historyRecords.save(HistoryRecord.builder().entityType("Household")
                .entityId(String.valueOf(household.getId())).actionType("CREATE").build());
        historyRecords.save(HistoryRecord.builder().entityType("Household")
                .entityId(String.valueOf(household.getId())).actionType("UPDATE").build());
        assertEquals(2, historyRecords.findAllByEntityTypeAndEntityIdOrderByTimestampDesc(
                "Household", String.valueOf(household.getId())).size());
        assertEquals(1, historyRecords.findAllByActionType("CREATE").size());

        vehicleFeeConfigs.save(VehicleFeeConfig.builder()
                .vehicleType(VehicleType.MOTORBIKE).ticketType(TicketType.MONTHLY).price(80.0).build());
        assertEquals(80.0, vehicleFeeConfigs.findByVehicleTypeAndTicketType(
                VehicleType.MOTORBIKE, TicketType.MONTHLY).orElseThrow().getPrice());
    }
}
