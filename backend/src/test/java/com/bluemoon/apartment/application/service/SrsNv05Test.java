package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ParkingSlotRequest;
import com.bluemoon.apartment.api.request.ResidentVehicleRegisterRequest;
import com.bluemoon.apartment.api.request.VehicleRequest;
import com.bluemoon.apartment.common.error.DuplicateDataException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeBatchType;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.ParkingSlot;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchTypeRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.FeeTypeRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.ParkingSlotRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Đối chiếu SRS NV05: UC046 tra cứu, UC047 đăng ký, UC048 chuyển trạng thái, UC049-050 vị trí gửi. */
class SrsNv05Test {

    private static class Fixture {
        final List<Vehicle> vehicles = new ArrayList<>();
        final List<ParkingSlot> slots = new ArrayList<>();
        final List<FeeCollection> collections = new ArrayList<>();
        final AtomicInteger ids = new AtomicInteger(100);
        final HistoryRecordService historyMock = mock(HistoryRecordService.class);

        final Household household = Household.builder().id(1).householdCode("HH01")
                .apartmentNumber("101").areaM2(50.0).build();
        final Household endedHousehold = Household.builder().id(2).householdCode("HH02")
                .status(HouseholdStatus.ENDED).build();
        final Household otherHousehold = Household.builder().id(3).householdCode("HH03").build();

        final Resident callerResident = Resident.builder().id(50).household(household).fullName("Resident").build();
        final AppUser caller = AppUser.builder().id("u50").username("resident1")
                .resident(callerResident).build();

        final VehicleService vehicleService;
        final ParkingSlotService slotService;
        final ResidencyService residencyMock;

        Fixture() {
            VehicleRepository vehicleRepo = mock(VehicleRepository.class);
            when(vehicleRepo.save(any())).thenAnswer(inv -> {
                Vehicle v = inv.getArgument(0);
                if (v.getId() == null) v.setId(ids.incrementAndGet());
                if (!vehicles.contains(v)) vehicles.add(v);
                return v;
            });
            when(vehicleRepo.findById(any())).thenAnswer(inv -> vehicles.stream()
                    .filter(v -> v.getId().equals(inv.getArgument(0))).findFirst());
            when(vehicleRepo.findAll()).thenAnswer(inv -> List.copyOf(vehicles));
            when(vehicleRepo.findAllByHouseholdId(any())).thenAnswer(inv -> vehicles.stream()
                    .filter(v -> v.getHousehold() != null
                            && v.getHousehold().getId().equals(inv.getArgument(0)))
                    .toList());
            when(vehicleRepo.existsByLicensePlateAndStatusIn(any(), any())).thenAnswer(inv -> {
                String plate = inv.getArgument(0);
                Collection<?> statuses = inv.getArgument(1);
                return vehicles.stream().anyMatch(v -> plate.equals(v.getLicensePlate())
                        && statuses.contains(v.getStatus()));
            });
            when(vehicleRepo.findAllByStatus(any())).thenAnswer(inv -> vehicles.stream()
                    .filter(v -> v.getStatus() == inv.getArgument(0)).toList());
            when(vehicleRepo.findAllByParkingSlotId(any())).thenAnswer(inv -> vehicles.stream()
                    .filter(v -> v.getParkingSlot() != null
                            && v.getParkingSlot().getId().equals(inv.getArgument(0)))
                    .toList());

            HouseholdRepository householdRepo = mock(HouseholdRepository.class);
            when(householdRepo.findById(1)).thenReturn(Optional.of(household));
            when(householdRepo.findById(2)).thenReturn(Optional.of(endedHousehold));
            when(householdRepo.findById(3)).thenReturn(Optional.of(otherHousehold));

            AppUserRepository users = mock(AppUserRepository.class);
            when(users.findByUsername("resident1")).thenReturn(Optional.of(caller));
            ResidencyService residency = mock(ResidencyService.class);
            when(residency.isResiding(50)).thenReturn(true);

            ParkingSlotRepository slotRepo = mock(ParkingSlotRepository.class);
            when(slotRepo.save(any())).thenAnswer(inv -> {
                ParkingSlot s = inv.getArgument(0);
                if (s.getId() == null) s.setId(ids.incrementAndGet());
                if (!slots.contains(s)) slots.add(s);
                return s;
            });
            when(slotRepo.findById(any())).thenAnswer(inv -> slots.stream()
                    .filter(s -> s.getId().equals(inv.getArgument(0))).findFirst());
            when(slotRepo.findAll()).thenAnswer(inv -> List.copyOf(slots));
            when(slotRepo.existsByCodeIgnoreCase(any())).thenAnswer(inv -> slots.stream()
                    .anyMatch(s -> s.getCode().equalsIgnoreCase(inv.getArgument(0))));
            when(slotRepo.findByCodeIgnoreCase(any())).thenAnswer(inv -> slots.stream()
                    .filter(s -> s.getCode().equalsIgnoreCase(inv.getArgument(0))).findFirst());

            FeeCollectionRepository collectionRepo = mock(FeeCollectionRepository.class);
            when(collectionRepo.findAllByHouseholdId(any())).thenAnswer(inv -> collections.stream()
                    .filter(c -> c.getHousehold() != null
                            && c.getHousehold().getId().equals(inv.getArgument(0)))
                    .toList());

            this.vehicleService = new VehicleService(vehicleRepo, householdRepo, slotRepo, collectionRepo,
                    users, residency, historyMock);
            this.slotService = new ParkingSlotService(slotRepo, vehicleRepo);
            this.residencyMock = residency;
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken("resident1", "n/a", List.of()));
        }
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    // VehicleService.create returns a response; tests need the entity as well.
    private static Vehicle create(VehicleService service, Fixture f, String plate, VehicleType type) {
        var response = service.create(new VehicleRequest(1, plate, type, null));
        return f.vehicles.stream().filter(v -> v.getId().equals(response.id())).findFirst().orElseThrow();
    }

    @Test
    void plateNormalizedAndUniqueOnlyAmongSendingOrPending() {
        Fixture f = new Fixture();
        Vehicle vehicle = create(f.vehicleService, f, " 29a 111-11 ", VehicleType.CAR);
        assertEquals("29a 111-11", vehicle.getLicensePlate()); // BR-NV05-02: lưu dạng thô đã cắt đầu/cuối
        assertEquals(VehicleStatus.SENDING, vehicle.getStatus());
        assertTrue(vehicle.getIsActive());
        assertEquals("resident1", vehicle.getCreatedBy());

        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.create(new VehicleRequest(1, "29A11111", VehicleType.CAR, null)));
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.registerByResident(
                        new ResidentVehicleRegisterRequest(1, "29a-11111", VehicleType.MOTORBIKE)));
        // C3/BR-NV05-02: khoá sau chuẩn hoá chỉ cần 1-15 ký tự (bỏ tối thiểu 4 ký tự); ký tự ngoài
        // chữ/số/khoảng trắng/gạch ngang vẫn bị chặn.
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.create(new VehicleRequest(1, "29A@111", VehicleType.CAR, null)));
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.create(new VehicleRequest(1, "ABCDEFGHIJKLMNOPQ", VehicleType.CAR, null)));

        // Biển từng thuộc xe đã ngừng gửi: chưa xác nhận thì cảnh báo (UC047 đợt B2), xác nhận mới lưu
        f.vehicleService.stopSending(vehicle.getId(), "moved out");
        assertThrows(InvalidRequestException.class, () -> f.vehicleService.registerByResident(
                new ResidentVehicleRegisterRequest(1, "29A-11111", VehicleType.CAR, null)));
        var again = f.vehicleService.registerByResident(
                new ResidentVehicleRegisterRequest(1, "29A-11111", VehicleType.CAR, true));
        assertEquals("29A-11111", again.licensePlate());
        assertEquals(VehicleStatus.PENDING_VERIFICATION, again.status());
        assertEquals(0, f.vehicles.stream().filter(v -> v.getStatus() == VehicleStatus.SENDING).count());
        assertEquals(1, f.vehicles.stream().filter(v -> v.getStatus() == VehicleStatus.STOPPED).count());
        assertEquals(1, f.vehicles.stream().filter(v -> v.getStatus() == VehicleStatus.PENDING_VERIFICATION).count());
    }

    @Test
    void residentPendingMustBeVerifiedAndCancelledIsTerminal() {
        Fixture f = new Fixture();
        var pending = f.vehicleService.registerByResident(
                new ResidentVehicleRegisterRequest(1, "30A-12345", VehicleType.MOTORBIKE));
        assertEquals(VehicleStatus.PENDING_VERIFICATION, pending.status());
        assertEquals(false, pending.isActive());

        // Chưa xác minh thì chưa gắn được vị trí
        var slot = f.slotService.create(new ParkingSlotRequest("P1", "B1", null));
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.assignParkingSlot(pending.id(), slot.id()));

        var sending = f.vehicleService.verify(pending.id(), true, "matched registration");
        assertEquals(VehicleStatus.SENDING, sending.status());
        assertNull(sending.parkingSlotId());

        // Đã đang gửi thì không xác minh lại
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.verify(pending.id(), true, null));

        var second = f.vehicleService.registerByResident(
                new ResidentVehicleRegisterRequest(1, "30A-99999", VehicleType.CAR));
        // UC048: lý do từ chối xác minh không bắt buộc
        var rejectedWithoutReason = f.vehicleService.verify(second.id(), false, " ");
        assertEquals(VehicleStatus.CANCELLED, rejectedWithoutReason.status());
        assertNull(rejectedWithoutReason.statusReason());

        var thirdPending = f.vehicleService.registerByResident(
                new ResidentVehicleRegisterRequest(1, "30A-88888", VehicleType.CAR));
        var rejected = f.vehicleService.verify(thirdPending.id(), false, "not registered with building");
        assertEquals(VehicleStatus.CANCELLED, rejected.status());
        assertEquals("not registered with building", rejected.statusReason());

        // Đã huỷ là terminal: không sửa, không huỷ lại
        assertThrows(InvalidRequestException.class, () -> f.vehicleService.update(second.id(),
                new VehicleRequest(1, "30A-99999", VehicleType.CAR, null)));
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.cancelRegistration(second.id(), "again", true));

        // Cư dân chỉ tự huỷ khi còn chờ xác minh
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.cancelRegistration(pending.id(), null, false));
        var third = f.vehicleService.registerByResident(
                new ResidentVehicleRegisterRequest(1, "30A-77777", VehicleType.CAR));
        var selfCancelled = f.vehicleService.cancelRegistration(third.id(), null, false);
        assertEquals(VehicleStatus.CANCELLED, selfCancelled.status());
    }

    @Test
    void adminCancelRequiresSendingAndReasonWhileStopIgnoresIssuedFee() {
        Fixture f = new Fixture();
        Vehicle vehicle = create(f.vehicleService, f, "29A-55555", VehicleType.CAR);
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.cancelRegistration(vehicle.getId(), "  ", true));
        var cancelled = f.vehicleService.cancelRegistration(vehicle.getId(), "duplicate registration", true);
        assertEquals(VehicleStatus.CANCELLED, cancelled.status());

        // Xe đang chờ: BQT không huỷ đăng ký sai mà dùng từ chối xác minh
        var pending = f.vehicleService.registerByResident(
                new ResidentVehicleRegisterRequest(1, "29A-66667", VehicleType.CAR));
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.cancelRegistration(pending.id(), "wrong", true));

        // Ngừng gửi luôn được phép kể cả khi đã phát sinh phí (khác huỷ đăng ký sai)
        Vehicle sending = create(f.vehicleService, f, "29A-66666", VehicleType.MOTORBIKE);
        f.collections.add(FeeCollection.builder().id(1).household(f.household)
                .feeBatch(FeeBatch.builder().id(9).status(FeeBatchStatus.ISSUED).build())
                .basisDescription("Vehicles of household [" + sending.getId() + "] x 70000 VND = 70000 VND")
                .amount(70_000.0).isPaid(false).voided(false).createdBy("system").build());
        var stopped = f.vehicleService.stopSending(sending.getId(), null);
        assertEquals(VehicleStatus.STOPPED, stopped.status());
        assertTrue(f.vehicles.stream().noneMatch(v -> v.getStatus() == VehicleStatus.STOPPED && v.getIsActive()));

        // Huỷ đăng ký sai từ đang gửi phải chặn khi đã phát sinh phí
        Vehicle sending2 = create(f.vehicleService, f, "29A-66668", VehicleType.CAR);
        f.collections.add(FeeCollection.builder().id(2).household(f.household)
                .feeBatch(FeeBatch.builder().id(9).status(FeeBatchStatus.ISSUED).build())
                .basisDescription("Vehicles of household [" + sending2.getId() + "] x 70000 VND = 70000 VND")
                .amount(70_000.0).isPaid(false).voided(false).createdBy("system").build());
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.cancelRegistration(sending2.getId(), "duplicate", true));
        assertEquals(VehicleStatus.SENDING, sending2.getStatus());
    }

    @Test
    void parkingSlotRulesAndOneToOneAssignment() {
        Fixture f = new Fixture();
        var slot = f.slotService.create(new ParkingSlotRequest("  P1  ", "B1", " near ramp "));
        assertEquals("P1", slot.code());
        assertEquals("near ramp", slot.description());
        assertEquals(false, slot.stopped());

        assertThrows(DuplicateDataException.class,
                () -> f.slotService.create(new ParkingSlotRequest("p1", null, null)));
        assertThrows(InvalidRequestException.class,
                () -> f.slotService.create(new ParkingSlotRequest("X".repeat(21), null, null)));

        Vehicle first = create(f.vehicleService, f, "29A-10001", VehicleType.CAR);
        Vehicle second = create(f.vehicleService, f, "29A-10002", VehicleType.CAR);

        var assigned = f.vehicleService.assignParkingSlot(first.getId(), slot.id());
        assertEquals(slot.id(), assigned.parkingSlotId());
        assertEquals("P1", assigned.parkingSlotCode());
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.assignParkingSlot(second.getId(), slot.id()));

        // Đã từng gắn -> không sửa mã; vẫn sửa được khu vực
        assertThrows(InvalidRequestException.class,
                () -> f.slotService.update(slot.id(), new ParkingSlotRequest("P2", "B1", null)));
        assertEquals("B2", f.slotService.update(slot.id(), new ParkingSlotRequest("P1", " B2 ", null)).area());

        // Còn xe đang gửi -> không ngừng dùng vị trí
        assertThrows(InvalidRequestException.class, () -> f.slotService.stopUsing(slot.id()));

        // Gỡ vị trí giải phóng ngay cho xe khác
        f.vehicleService.unassignParkingSlot(first.getId());
        f.vehicleService.assignParkingSlot(second.getId(), slot.id());
        assertEquals(second.getId(), f.slotService.vehicleBySlot(slot.id()).id());
        assertEquals(0, f.slotService.list(true).stream().filter(s -> s.id().equals(slot.id())).count());

        // Ngừng gửi xe giải phóng vị trí rồi mới ngừng dùng được; ngừng dùng là cuối
        f.vehicleService.stopSending(second.getId(), null);
        var stoppedSlot = f.slotService.stopUsing(slot.id());
        assertTrue(stoppedSlot.stopped());
        assertNull(f.slotService.vehicleBySlot(slot.id()));
        assertThrows(InvalidRequestException.class, () -> f.slotService.stopUsing(slot.id()));
        // UC049: vị trí đã ngừng vẫn sửa khu vực/mô tả; chỉ khoá mã vị trí.
        assertEquals("B3", f.slotService.update(slot.id(), new ParkingSlotRequest("P1", "B3", null)).area());
        assertThrows(InvalidRequestException.class,
                () -> f.slotService.update(slot.id(), new ParkingSlotRequest("P9", "B3", null)));
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.assignParkingSlot(first.getId(), slot.id()));
    }

    @Test
    void pendingOlderThanThirtyDaysIsAutoCancelled() {
        Fixture f = new Fixture();
        var oldPending = f.vehicleService.registerByResident(
                new ResidentVehicleRegisterRequest(1, "29A-20001", VehicleType.CAR));
        f.vehicles.stream().filter(v -> v.getId().equals(oldPending.id()))
                .forEach(v -> v.setRegisteredDate(LocalDate.now().minusDays(31)));
        var freshPending = f.vehicleService.registerByResident(
                new ResidentVehicleRegisterRequest(1, "29A-20002", VehicleType.CAR));

        assertEquals(1, f.vehicleService.autoCancelExpiredPending());
        assertEquals(VehicleStatus.CANCELLED,
                f.vehicles.stream().filter(v -> v.getId().equals(oldPending.id())).findFirst().orElseThrow().getStatus());
        assertEquals(VehicleStatus.PENDING_VERIFICATION,
                f.vehicles.stream().filter(v -> v.getId().equals(freshPending.id())).findFirst().orElseThrow().getStatus());
    }

    @Test
    void vehicleStatusFilterAndSearchByNormalizedPlate() {
        Fixture f = new Fixture();
        create(f.vehicleService, f, "29A-30001", VehicleType.CAR);
        Vehicle pending = f.vehicles.get(0);
        f.vehicleService.stopSending(pending.getId(), null);
        create(f.vehicleService, f, "29A-30002", VehicleType.MOTORBIKE);

        var sending = f.vehicleService.search(VehicleStatus.SENDING, null, null);
        assertEquals(1, sending.size());
        assertEquals("29A-30002", sending.get(0).licensePlate());

        var byPlate = f.vehicleService.search(null, null, "29a-30001");
        assertEquals(1, byPlate.size());
        assertEquals("29A-30001", byPlate.get(0).licensePlate());

        var byType = f.vehicleService.search(null, VehicleType.MOTORBIKE, null);
        assertEquals(1, byType.size());
        assertEquals(0, f.vehicleService.search(null, VehicleType.CAR, "99999").size());
    }

    @Test
    void endedHouseholdCannotRegisterNewVehicle() {
        Fixture f = new Fixture();
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.create(new VehicleRequest(2, "29A-40001", VehicleType.CAR, null)));
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.registerByResident(
                        new ResidentVehicleRegisterRequest(2, "29A-40002", VehicleType.CAR)));
    }

    @Test
    void perVehicleFeeCountsSendingOnlyAndSnapshotsVehicleIds() {
        Fixture f = new Fixture();
        Vehicle sending = create(f.vehicleService, f, "29A-50001", VehicleType.CAR);
        create(f.vehicleService, f, "29A-50002", VehicleType.CAR);
        f.vehicleService.stopSending(f.vehicles.get(1).getId(), null);
        f.vehicleService.registerByResident(new ResidentVehicleRegisterRequest(1, "29A-50003", VehicleType.CAR));

        FeeBatch batch = FeeBatch.builder().id(7).name("T12")
                .period(YearMonth.of(2026, 12)).status(FeeBatchStatus.DRAFT)
                .build();
        FeeType feeType = FeeType.builder().id(11).name("Motorbike/Car fee")
                .calculationType(FeeCalculationType.PER_VEHICLE).build();
        FeeBatchType type = FeeBatchType.builder().id(21).feeBatch(batch).feeType(feeType)
                .calculationType(FeeCalculationType.PER_VEHICLE).carPriceVnd(70_000L).build();

        FeeBatchRepository batches = mock(FeeBatchRepository.class);
        when(batches.findById(7)).thenReturn(Optional.of(batch));
        FeeBatchTypeRepository batchTypes = mock(FeeBatchTypeRepository.class);
        when(batchTypes.findAllByFeeBatchId(7)).thenReturn(List.of(type));
        HouseholdRepository householdRepo = mock(HouseholdRepository.class);
        when(householdRepo.findAll()).thenReturn(List.of(f.household));
        FeeCollectionRepository collectionRepo = mock(FeeCollectionRepository.class);
        when(collectionRepo.findAllByFeeBatchId(any())).thenReturn(List.of());
        when(collectionRepo.findAllByHouseholdIdAndFeeTypeIdAndYearMonthAndVoidedIsFalse(any(), any(), any()))
                .thenReturn(List.of());
        VehicleRepository vehicleRepo = mock(VehicleRepository.class);
        when(vehicleRepo.findAllByHouseholdId(1)).thenAnswer(inv -> f.vehicles.stream()
                .filter(v -> v.getHousehold() != null && v.getHousehold().getId().equals(1)).toList());

        FeeBatchService service = new FeeBatchService(batches, batchTypes,
                mock(com.bluemoon.apartment.domain.repository.FeeBatchHouseholdAmountRepository.class),
                mock(FeeTypeRepository.class), collectionRepo, householdRepo, mock(ResidentRepository.class),
                vehicleRepo);

        var preview = service.preview(7);
        assertEquals(1, preview.rows().size());
        assertEquals(70_000L, preview.rows().get(0).amountVnd());
        assertTrue(preview.rows().get(0).basis().contains(sending.getLicensePlate())
                && preview.rows().get(0).basis().contains("70.000 ₫"),
                preview.rows().get(0).basis());
        assertEquals(70_000L, preview.totalAmountVnd());
    }

    @Test
    void residentCanEditOwnPendingVehicleOnly() {
        Fixture f = new Fixture();
        var pending = f.vehicleService.registerByResident(
                new ResidentVehicleRegisterRequest(1, "31A-11111", VehicleType.CAR));
        var edited = f.vehicleService.residentUpdate(pending.id(),
                new VehicleRequest(1, "31a-22222", VehicleType.MOTORBIKE, null));
        assertEquals("31a-22222", edited.licensePlate());
        assertEquals(VehicleType.MOTORBIKE, edited.type());

        f.vehicleService.verify(pending.id(), true, null);
        // Đang gửi: cư dân không sửa biển/loại được (chỉ BQT), không tự huỷ được
        assertThrows(InvalidRequestException.class, () -> f.vehicleService.residentUpdate(pending.id(),
                new VehicleRequest(1, "31A-33333", VehicleType.CAR, null)));
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.residentCancel(pending.id(), "changed my mind"));

        // Cư dân gắn/đổi/gỡ vị trí và ngừng gửi xe của hộ mình
        var slot = f.slotService.create(new ParkingSlotRequest("R1", null, null));
        assertEquals(slot.id(), f.vehicleService.residentAssignParkingSlot(pending.id(), slot.id()).parkingSlotId());
        assertNull(f.vehicleService.residentUnassignParkingSlot(pending.id()).parkingSlotId());
        assertEquals(VehicleStatus.STOPPED, f.vehicleService.residentStopSending(pending.id(), "sold").status());
    }

    @Test
    void residentScopeFollowsAccountToResidentToHousehold() {
        Fixture f = new Fixture();
        // Xe của hộ khác: ngoài phạm vi cư dân
        var other = f.vehicleService.create(new VehicleRequest(3, "32A-11111", VehicleType.CAR, null));
        assertThrows(InvalidRequestException.class, () -> f.vehicleService.residentStopSending(other.id(), null));
        assertThrows(InvalidRequestException.class, () -> f.vehicleService.residentCancel(other.id(), null));

        // Hồ sơ đã kết thúc cư trú: ngoài phạm vi
        when(f.residencyMock.isResiding(50)).thenReturn(false);
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.registerByResident(
                        new ResidentVehicleRegisterRequest(1, "32A-22222", VehicleType.CAR)));
        assertThrows(InvalidRequestException.class,
                () -> f.vehicleService.residentStopSending(
                        f.vehicleService.create(new VehicleRequest(1, "32A-33333", VehicleType.CAR, null)).id(),
                        null));
    }

    @Test
    void vehicleChangesAreAuditedWithOldToNewValues() {
        Fixture f = new Fixture();
        Vehicle vehicle = create(f.vehicleService, f, "29A-12321", VehicleType.CAR);
        verify(f.historyMock).recordAction("Vehicle", vehicle.getId(), "CREATE",
                "licensePlate: -> 29A-12321; type: -> CAR; status: -> SENDING");

        f.vehicleService.update(vehicle.getId(),
                new VehicleRequest(1, "29A-12322", VehicleType.MOTORBIKE, null));
        verify(f.historyMock).recordAction("Vehicle", vehicle.getId(), "UPDATE",
                "licensePlate: 29A-12321 -> 29A-12322; type: CAR -> MOTORBIKE; household: 1 -> 1");

        f.vehicleService.stopSending(vehicle.getId(), "sold");
        verify(f.historyMock).recordAction("Vehicle", vehicle.getId(), "STOP_SENDING",
                "status: SENDING -> STOPPED; parkingSlot: null -> null; reason: sold");
    }
}
