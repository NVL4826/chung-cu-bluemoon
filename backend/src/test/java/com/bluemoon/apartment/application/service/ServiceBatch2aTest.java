package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.FeeCollectionRequest;
import com.bluemoon.apartment.api.request.UtilityBillRequest;
import com.bluemoon.apartment.api.request.VehicleFeeRequest;
import com.bluemoon.apartment.api.request.VehicleRequest;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.entity.VehicleFee;
import com.bluemoon.apartment.domain.entity.VehicleFeeConfig;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.FeeTypeRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.UtilityBillRepository;
import com.bluemoon.apartment.domain.repository.VehicleFeeConfigRepository;
import com.bluemoon.apartment.domain.repository.VehicleFeeRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.TicketType;
import com.bluemoon.apartment.domain.vocabulary.UtilityType;
import com.bluemoon.apartment.domain.vocabulary.VehicleStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ServiceBatch2aTest {

    private static Household household(int id, double area) {
        return Household.builder().id(id).householdCode("HH" + id).apartmentNumber("A-1")
                .areaM2(area).address("1 Street").ownerName("Owner").phoneNumber("0909").build();
    }

    private static FeeType feeType(int id, boolean perM2, double price) {
        return FeeType.builder().id(id).name("Fee" + id).description("d")
                .pricePerM2(price).isPerM2(perM2).isRequired(true).build();
    }

    // ---------- FeeCollection ----------

    @Test
    void feeCollectionCreateFallbackAmountAndDuplicateGuard() {
        FeeCollectionRepository collections = mock(FeeCollectionRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        FeeTypeRepository feeTypes = mock(FeeTypeRepository.class);
        FeeCollectionService service = new FeeCollectionService(
                collections, households, feeTypes, mock(HistoryRecordService.class));

        when(households.findById(1)).thenReturn(Optional.of(household(1, 80.0)));
        when(feeTypes.findById(2)).thenReturn(Optional.of(feeType(2, true, 5.0)));
        YearMonth month = YearMonth.of(2026, 12);
        when(collections.findAllByHouseholdIdAndYearMonth(1, month)).thenReturn(List.of());
        when(collections.save(any())).thenAnswer(inv -> {
            FeeCollection entity = inv.getArgument(0);
            entity.setId(9);
            return entity;
        });

        var created = service.create(new FeeCollectionRequest(1, 2, month, null, null, null, null, null));
        assertEquals(400.0, created.amount());
        assertFalse(created.isPaid());

        FeeCollection existing = FeeCollection.builder().id(3).household(household(1, 80.0))
                .feeType(feeType(2, true, 5.0)).yearMonth(month).amount(10.0).isPaid(false).build();
        when(collections.findAllByHouseholdIdAndYearMonth(1, month)).thenReturn(List.of(existing));
        var duplicate = assertThrows(InvalidRequestException.class, () -> service.create(
                new FeeCollectionRequest(1, 2, month, 10.0, false, null, null, null)));
        assertEquals("Fee collection already exists for this household, fee type, and month", duplicate.getMessage());
    }

    @Test
    void feeCollectionUpdateMarkingPaidSetsPaymentFields() {
        FeeCollectionRepository collections = mock(FeeCollectionRepository.class);
        FeeCollectionService service = new FeeCollectionService(collections, mock(HouseholdRepository.class),
                mock(FeeTypeRepository.class), mock(HistoryRecordService.class));

        FeeCollection collection = FeeCollection.builder().id(4).household(household(1, 50.0))
                .feeType(feeType(2, false, 100.0)).yearMonth(YearMonth.of(2026, 12))
                .amount(100.0).isPaid(false).build();
        when(collections.findById(4)).thenReturn(Optional.of(collection));
        when(collections.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var updated = service.update(4, new FeeCollectionRequest(1, 2, YearMonth.of(2026, 12),
                120.0, true, LocalDate.of(2026, 12, 5), "payer", "collector"));

        assertTrue(updated.isPaid());
        assertEquals(LocalDate.of(2026, 12, 5), updated.paidDate());
        assertEquals("collector", updated.collectedBy());
        assertEquals(120.0, updated.amount());

        assertEquals("Fee collection is already marked as paid",
                assertThrows(InvalidRequestException.class, () -> service.markPaid(4, "collector")).getMessage());
    }

    @Test
    void feeCollectionGenerationSkipsExistingAndStatsCompute() {
        FeeCollectionRepository collections = mock(FeeCollectionRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        FeeTypeRepository feeTypes = mock(FeeTypeRepository.class);
        FeeCollectionService service = new FeeCollectionService(
                collections, households, feeTypes, mock(HistoryRecordService.class));
        YearMonth month = YearMonth.of(2026, 12);

        when(feeTypes.findAllByIsRequired(true)).thenReturn(List.of(feeType(2, true, 5.0), feeType(3, false, 50.0)));
        when(households.findAll()).thenReturn(List.of(household(1, 80.0)));
        FeeCollection existing = FeeCollection.builder().id(1).household(household(1, 80.0))
                .feeType(feeType(2, true, 5.0)).yearMonth(month).amount(400.0).isPaid(false).build();
        when(collections.findAllByHouseholdIdAndYearMonth(1, month)).thenReturn(List.of(existing));

        service.generateMonthlyCollections(month);
        verify(collections, times(1)).save(any());
        ArgumentCaptor<FeeCollection> saved = ArgumentCaptor.forClass(FeeCollection.class);
        verify(collections).save(saved.capture());
        assertEquals(50.0, saved.getValue().getAmount());
        assertEquals("system", saved.getValue().getCreatedBy());

        when(collections.sumExpectedAmountForMonth(month)).thenReturn(200.0);
        when(collections.sumCollectedAmountForMonth(month)).thenReturn(50.0);
        var stats = service.statsByMonth(month);
        assertEquals(200.0, stats.get("expectedAmount"));
        assertEquals(150.0, stats.get("remainingAmount"));
        assertEquals(25.0, stats.get("collectionRate"));
    }

    // ---------- UtilityBill ----------

    @Test
    void utilityBillCreateStartsUnpaidAndMarkPaidStampsDate() {
        UtilityBillRepository bills = mock(UtilityBillRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        UtilityBillService service = new UtilityBillService(bills, households);
        when(households.findById(1)).thenReturn(Optional.of(household(1, 50.0)));
        when(bills.save(any())).thenAnswer(inv -> {
            com.bluemoon.apartment.domain.entity.UtilityBill entity = inv.getArgument(0);
            entity.setId(6);
            return entity;
        });

        var created = service.create(new UtilityBillRequest(1, "2026-12", UtilityType.ELECTRICITY, 300.0));
        assertFalse(created.isPaid());

        com.bluemoon.apartment.domain.entity.UtilityBill bill = com.bluemoon.apartment.domain.entity.UtilityBill.builder()
                .id(6).household(household(1, 50.0)).monthYear("2026-12").type(UtilityType.ELECTRICITY)
                .amount(300.0).isPaid(false).build();
        when(bills.findById(6)).thenReturn(Optional.of(bill));
        var paid = service.markPaid(6);
        assertTrue(paid.isPaid());
        assertEquals(LocalDate.now(), paid.paidDate());
    }

    // ---------- Vehicle ----------

    @Test
    void vehicleDuplicatePlateToggleAndCreateDefaults() {
        VehicleRepository vehicles = mock(VehicleRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        VehicleService service = new VehicleService(vehicles, households, mock(com.bluemoon.apartment.domain.repository.ParkingSlotRepository.class), mock(com.bluemoon.apartment.domain.repository.FeeCollectionRepository.class), mock(com.bluemoon.apartment.domain.repository.AppUserRepository.class), mock(ResidencyService.class), mock(HistoryRecordService.class));
        when(households.findById(1)).thenReturn(Optional.of(household(1, 50.0)));
        when(vehicles.existsByLicensePlateAndStatusIn(eq("29A11111"), any())).thenReturn(true);

        var duplicate = assertThrows(InvalidRequestException.class, () -> service.create(
                new VehicleRequest(1, "29A-11111", VehicleType.CAR, null)));
        assertEquals("License plate already exists", duplicate.getMessage());

        when(vehicles.existsByLicensePlateAndStatusIn(eq("29A22222"), any())).thenReturn(false);
        when(vehicles.save(any())).thenAnswer(inv -> {
            Vehicle entity = inv.getArgument(0);
            entity.setId(2);
            return entity;
        });
        var created = service.create(new VehicleRequest(1, "29A-22222", VehicleType.MOTORBIKE, null));
        assertTrue(created.isActive());
        assertEquals("system", created.createdBy());

        Vehicle entity = Vehicle.builder().id(2).household(household(1, 50.0))
                .licensePlate("29A22222").type(VehicleType.MOTORBIKE).isActive(true)
                .status(VehicleStatus.SENDING).build();
        when(vehicles.findById(2)).thenReturn(Optional.of(entity));
        var stopped = service.stopSending(2, null);
        assertEquals(VehicleStatus.STOPPED, stopped.status());
        assertThrows(InvalidRequestException.class, () -> service.update(2,
                new VehicleRequest(1, "29A-33333", VehicleType.CAR, null)));
    }

    // ---------- VehicleFee ----------

    private Vehicle vehicle(int id) {
        return Vehicle.builder().id(id).household(household(1, 50.0)).licensePlate("29A-1")
                .type(VehicleType.MOTORBIKE).isActive(true).build();
    }

    @Test
    void vehicleFeeMonthlyCreationDerivesValidityAndResponseFields() {
        VehicleFeeRepository fees = mock(VehicleFeeRepository.class);
        VehicleRepository vehicles = mock(VehicleRepository.class);
        VehicleFeeConfigRepository configs = mock(VehicleFeeConfigRepository.class);
        VehicleFeeService service = new VehicleFeeService(fees, vehicles, configs);

        when(vehicles.findById(1)).thenReturn(Optional.of(vehicle(1)));
        when(configs.findByVehicleTypeAndTicketType(VehicleType.MOTORBIKE, TicketType.MONTHLY))
                .thenReturn(Optional.of(VehicleFeeConfig.builder().price(80.0).build()));
        when(fees.save(any())).thenAnswer(inv -> {
            VehicleFee entity = inv.getArgument(0);
            entity.setId(3);
            return entity;
        });

        var created = service.create(new VehicleFeeRequest(1, "2026-12", "MONTHLY", null));
        assertEquals(80.0, created.amount());
        assertEquals("MONTHLY", created.ticketType());
        assertEquals("2026-12-01", created.validFrom());
        assertEquals("2026-12-31", created.validTo());

        assertEquals("Invalid ticket type: WEEKLY",
                assertThrows(InvalidRequestException.class,
                        () -> service.create(new VehicleFeeRequest(1, "2026-12", "WEEKLY", null))).getMessage());
    }

    @Test
    void vehicleFeeDayTicketAndDecemberRenewal() {
        VehicleFeeRepository fees = mock(VehicleFeeRepository.class);
        VehicleRepository vehicles = mock(VehicleRepository.class);
        VehicleFeeConfigRepository configs = mock(VehicleFeeConfigRepository.class);
        VehicleFeeService service = new VehicleFeeService(fees, vehicles, configs);
        when(vehicles.findById(1)).thenReturn(Optional.of(vehicle(1)));
        when(configs.findByVehicleTypeAndTicketType(VehicleType.MOTORBIKE, TicketType.DAILY))
                .thenReturn(Optional.of(VehicleFeeConfig.builder().price(10.0).build()));
        when(configs.findByVehicleTypeAndTicketType(VehicleType.MOTORBIKE, TicketType.MONTHLY))
                .thenReturn(Optional.of(VehicleFeeConfig.builder().price(80.0).build()));
        when(fees.save(any())).thenAnswer(inv -> inv.getArgument(0));

        assertEquals("Day is required for daily ticket",
                assertThrows(InvalidRequestException.class,
                        () -> service.createDayTicket(new VehicleFeeRequest(1, null, "DAILY", null))).getMessage());

        var dayTicket = service.createDayTicket(new VehicleFeeRequest(1, null, "DAILY", "2026-12-24"));
        assertEquals("2026-12-24", dayTicket.day());
        assertEquals(null, dayTicket.monthYear());

        VehicleFee december = VehicleFee.builder().id(8).vehicle(vehicle(1)).monthYear("2026-12")
                .ticketType(TicketType.MONTHLY).amount(80.0).isPaid(true).build();
        when(fees.findById(8)).thenReturn(Optional.of(december));
        var renewed = service.renewMonthly(8);
        assertEquals("2027-01", renewed.monthYear());
        assertEquals("2027-01-01", renewed.validFrom());
        assertEquals("2027-01-31", renewed.validTo());
        assertFalse(renewed.isPaid());
    }
}
