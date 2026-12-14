package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ResidentVehicleRegisterRequest;
import com.bluemoon.apartment.api.request.VehicleRequest;
import com.bluemoon.apartment.api.response.VehicleResponse;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.validation.LicensePlateValidator;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.ParkingSlot;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.ParkingSlotRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Phương tiện theo SRS NV05 (UC046-048): 4 trạng thái chờ xác minh/đang gửi/đã ngừng/đã huỷ.
 * Cư dân tự đăng ký vào chờ xác minh; BQT đăng ký trực tiếp vào đang gửi; xác minh đạt mới gửi được,
 * không đạt thì huỷ kèm lý do; xe chờ xác minh không tính phí (NV03 chỉ tính xe đang gửi),
 * không gắn vị trí, vẫn chặn trùng biển đã chuẩn hoá; chờ quá 30 ngày tự huỷ (xem job dọn dẹp).
 * Không xoá cứng phương tiện trong mọi trường hợp.
 */
@Service
@Transactional
public class VehicleService {
    private final VehicleRepository vehicles;
    private final HouseholdRepository households;
    private final ParkingSlotRepository slots;
    private final FeeCollectionRepository feeCollections;
    private final AppUserRepository users;
    private final ResidencyService residency;
    private final HistoryRecordService history;

    public VehicleService(VehicleRepository vehicles, HouseholdRepository households,
                          ParkingSlotRepository slots, FeeCollectionRepository feeCollections,
                          AppUserRepository users, ResidencyService residency,
                          HistoryRecordService history) {
        this.vehicles = vehicles;
        this.households = households;
        this.slots = slots;
        this.feeCollections = feeCollections;
        this.users = users;
        this.residency = residency;
        this.history = history;
    }

    /** UC047 kênh BQT: đăng ký trực tiếp vào thẳng đang gửi; vị trí gửi là tùy chọn (gắn 1-1 nếu chọn). */
    public VehicleResponse create(VehicleRequest request) {
        Household household = requireActiveHousehold(request.householdId());
        // BR-NV05-02: lưu biển dạng thô đã cắt đầu/cuối; kiểm trùng/cảnh báo lịch sử theo khoá đối chiếu.
        String plate = LicensePlateValidator.raw(request.licensePlate());
        String plateKey = LicensePlateValidator.key(plate);
        requirePlateAvailable(plateKey, null);
        requirePlateHistoryConfirmed(plateKey, null, request.confirmPlateHistory());
        ParkingSlot slot = request.parkingSlotId() == null ? null
                : requireFreeSlot(request.parkingSlotId(), null);
        Vehicle vehicle = Vehicle.builder()
                .household(household)
                .licensePlate(plate)
                .type(request.type())
                .registeredDate(request.registeredDate() != null ? request.registeredDate() : LocalDate.now())
                .isActive(true)
                .status(VehicleStatus.SENDING)
                .statusChangedAt(LocalDateTime.now())
                .createdBy(CurrentUser.currentUsername())
                .build();
        if (slot != null) {
            slot.setEverAssigned(true);
            slots.save(slot);
            vehicle.setParkingSlot(slot);
        }
        Vehicle saved = vehicles.save(vehicle);
        history.recordAction("Vehicle", saved.getId(), "CREATE",
                "licensePlate: -> " + plate + "; type: -> " + request.type()
                        + "; status: -> " + VehicleStatus.SENDING);
        return respond(saved);
    }

    /** UC047 kênh cư dân: tự đăng ký vào chờ xác minh, chờ tính từ ngày đăng ký. */
    public VehicleResponse registerByResident(ResidentVehicleRegisterRequest request) {
        Household household = requireActiveHousehold(request.householdId());
        requireCallerHousehold(household.getId());
        String plate = LicensePlateValidator.raw(request.licensePlate());
        String plateKey = LicensePlateValidator.key(plate);
        requirePlateAvailable(plateKey, null);
        requirePlateHistoryConfirmed(plateKey, null, request.confirmPlateHistory());
        Vehicle saved = vehicles.save(Vehicle.builder()
                .household(household)
                .licensePlate(plate)
                .type(request.type())
                .registeredDate(LocalDate.now())
                .isActive(false)
                .status(VehicleStatus.PENDING_VERIFICATION)
                .statusChangedAt(LocalDateTime.now())
                .createdBy(CurrentUser.currentUsername())
                .build());
        history.recordAction("Vehicle", saved.getId(), "REGISTER",
                "licensePlate: -> " + plate + "; type: -> " + request.type()
                        + "; status: -> " + VehicleStatus.PENDING_VERIFICATION);
        return respond(saved);
    }

    /** UC048: xác minh đăng ký chờ — đạt chuyển đang gửi; không đạt huỷ, lý do không bắt buộc ≤500. */
    public VehicleResponse verify(Integer id, Boolean approved, String reason) {
        Vehicle vehicle = load(id);
        if (vehicle.getStatus() != VehicleStatus.PENDING_VERIFICATION) {
            throw new InvalidRequestException("Only a pending vehicle can be verified");
        }
        VehicleStatus before = vehicle.getStatus();
        String checkedReason = trimReason(reason);
        if (Boolean.TRUE.equals(approved)) {
            vehicle.setParkingSlot(null); // Xác minh đạt chuyển đang gửi, chưa gắn vị trí (BR-NV05-03/04).
            changeStatus(vehicle, VehicleStatus.SENDING, checkedReason);
            vehicle.setIsActive(true);
        } else {
            changeStatus(vehicle, VehicleStatus.CANCELLED, checkedReason);
            vehicle.setIsActive(false);
        }
        Vehicle saved = vehicles.save(vehicle);
        history.recordAction("Vehicle", id, Boolean.TRUE.equals(approved) ? "VERIFY_APPROVED" : "VERIFY_REJECTED",
                "status: " + before + " -> " + saved.getStatus()
                        + (checkedReason == null ? "" : "; reason: " + checkedReason));
        return respond(saved);
    }

    /**
     * UC048 hủy đăng ký: cư dân tự hủy chỉ khi chờ xác minh (không yêu cầu lý do);
     * BQT hủy đăng ký sai bắt buộc lý do ≤500 ký tự.
     */
    public VehicleResponse cancelRegistration(Integer id, String reason, boolean adminInitiated) {
        Vehicle vehicle = load(id);
        if (vehicle.getStatus() == VehicleStatus.CANCELLED) {
            throw new InvalidRequestException("Vehicle registration has already been cancelled");
        }
        if (adminInitiated) {
            // BQT chỉ huỷ đăng ký sai từ đang gửi và khi chưa phát sinh phí; xe chờ dùng từ chối xác minh.
            if (vehicle.getStatus() != VehicleStatus.SENDING) {
                throw new InvalidRequestException(
                        "The board can only cancel a sending vehicle; use verification rejection for a pending vehicle");
            }
            requireNoIssuedVehicleFee(vehicle);
        } else if (vehicle.getStatus() != VehicleStatus.PENDING_VERIFICATION) {
            throw new InvalidRequestException("Residents can only cancel a vehicle awaiting verification");
        }
        String checkedReason = adminInitiated
                ? requireReason(reason, "Cancellation reason is required")
                : trimReason(reason);
        VehicleStatus before = vehicle.getStatus();
        Integer oldSlot = vehicle.getParkingSlot() == null ? null : vehicle.getParkingSlot().getId();
        vehicle.setParkingSlot(null);
        changeStatus(vehicle, VehicleStatus.CANCELLED, checkedReason);
        vehicle.setIsActive(false);
        Vehicle saved = vehicles.save(vehicle);
        history.recordAction("Vehicle", id, "CANCEL_REGISTRATION",
                "status: " + before + " -> " + saved.getStatus()
                        + "; parkingSlot: " + oldSlot + " -> null"
                        + (checkedReason == null ? "" : "; reason: " + checkedReason));
        return respond(saved);
    }

    /** UC048: ngừng gửi xe đang gửi (giải phóng vị trí) luôn được phép, không phụ thuộc phí đã phát sinh. */
    public VehicleResponse stopSending(Integer id, String reason) {
        Vehicle vehicle = load(id);
        if (vehicle.getStatus() != VehicleStatus.SENDING) {
            throw new InvalidRequestException("Only a sending vehicle can be stopped");
        }
        String checkedReason = trimReason(reason);
        Integer oldSlot = vehicle.getParkingSlot() == null ? null : vehicle.getParkingSlot().getId();
        vehicle.setParkingSlot(null);
        changeStatus(vehicle, VehicleStatus.STOPPED, checkedReason);
        vehicle.setIsActive(false);
        Vehicle saved = vehicles.save(vehicle);
        history.recordAction("Vehicle", id, "STOP_SENDING",
                "status: SENDING -> " + saved.getStatus()
                        + "; parkingSlot: " + oldSlot + " -> null"
                        + (checkedReason == null ? "" : "; reason: " + checkedReason));
        return respond(saved);
    }

    /** UC048: gắn vị trí gửi xe 1-1, chỉ cho xe đang gửi với vị trí chưa ngừng dùng/chưa có xe gắn. */
    public VehicleResponse assignParkingSlot(Integer id, Integer slotId) {
        Vehicle vehicle = load(id);
        if (vehicle.getStatus() != VehicleStatus.SENDING) {
            throw new InvalidRequestException("Only a sending vehicle can be assigned a parking slot");
        }
        ParkingSlot slot = slots.findById(slotId)
                .orElseThrow(() -> new EntityNotFoundException("Parking slot not found with id: " + slotId));
        if (Boolean.TRUE.equals(slot.getStopped())) {
            throw new InvalidRequestException("Parking slot has been stopped");
        }
        boolean occupied = vehicles.findAllByParkingSlotId(slotId).stream()
                .anyMatch(v -> !v.getId().equals(vehicle.getId()) && v.getStatus() == VehicleStatus.SENDING);
        if (occupied) {
            throw new InvalidRequestException("Parking slot is already assigned to another vehicle");
        }
        Integer oldSlot = vehicle.getParkingSlot() == null ? null : vehicle.getParkingSlot().getId();
        slot.setEverAssigned(true);
        slots.save(slot);
        vehicle.setParkingSlot(slot);
        Vehicle saved = vehicles.save(vehicle);
        history.recordAction("Vehicle", id, "ASSIGN_PARKING_SLOT",
                "parkingSlot: " + oldSlot + " -> " + slot.getId());
        return respond(saved);
    }

    public VehicleResponse unassignParkingSlot(Integer id) {
        Vehicle vehicle = load(id);
        if (vehicle.getStatus() != VehicleStatus.SENDING) {
            throw new InvalidRequestException("Only a sending vehicle can release a parking slot");
        }
        Integer oldSlot = vehicle.getParkingSlot() == null ? null : vehicle.getParkingSlot().getId();
        vehicle.setParkingSlot(null);
        Vehicle saved = vehicles.save(vehicle);
        history.recordAction("Vehicle", id, "UNASSIGN_PARKING_SLOT",
                "parkingSlot: " + oldSlot + " -> null");
        return respond(saved);
    }

    /**
     * Tự huỷ các đăng ký chờ xác minh quá 30 ngày (SRS BR-NV05/BR-NV06-07; thông báo hệ thống
     * cho cư dân được nối ở đợt NV06). Trả số đăng ký đã tự huỷ.
     */
    public int autoCancelExpiredPending() {
        return cancelExpiredPendingVehicles().size();
    }

    /** Như {@link #autoCancelExpiredPending()} nhưng trả danh sách để NV06 phát thông báo hệ thống. */
    public java.util.List<Vehicle> cancelExpiredPendingVehicles() {
        LocalDate cutoff = LocalDate.now().minusDays(30);
        java.util.List<Vehicle> cancelled = new java.util.ArrayList<>();
        for (Vehicle vehicle : vehicles.findAllByStatus(VehicleStatus.PENDING_VERIFICATION)) {
            if (vehicle.getRegisteredDate() != null && vehicle.getRegisteredDate().isBefore(cutoff)) {
                vehicle.setParkingSlot(null);
                changeStatus(vehicle, VehicleStatus.CANCELLED,
                        "Automatically cancelled after 30 days awaiting verification");
                vehicle.setIsActive(false);
                vehicles.save(vehicle);
                history.recordAction("Vehicle", vehicle.getId(), "AUTO_CANCEL",
                        "status: PENDING_VERIFICATION -> CANCELLED; reason: awaiting verification over 30 days");
                cancelled.add(vehicle);
            }
        }
        return cancelled;
    }

    public VehicleResponse update(Integer id, VehicleRequest request) {
        Vehicle vehicle = load(id);
        // C2 (UC048): sửa phương tiện trên phiên bản cũ bị chặn.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(request.version(), vehicle.getVersion(), "Vehicle");
        if (vehicle.getStatus() == VehicleStatus.CANCELLED || vehicle.getStatus() == VehicleStatus.STOPPED) {
            throw new InvalidRequestException(
                    "A cancelled or stopped vehicle cannot be updated; register a new vehicle instead");
        }
        String plate = LicensePlateValidator.raw(request.licensePlate());
        String plateKey = LicensePlateValidator.key(plate);
        requirePlateAvailable(plateKey, id);
        // UC048 bước 4: biển mới chỉ từng thuộc xe đã ngừng/đã huỷ thì cảnh báo, xác nhận mới lưu.
        if (!plateKey.equals(LicensePlateValidator.key(vehicle.getLicensePlate()))) {
            requirePlateHistoryConfirmed(plateKey, id, request.confirmPlateHistory());
        }
        Household household = households.findById(request.householdId())
                .orElseThrow(() -> new EntityNotFoundException("Household not found"));

        String oldPlate = vehicle.getLicensePlate();
        VehicleType oldType = vehicle.getType();
        Integer oldHousehold = vehicle.getHousehold() == null ? null : vehicle.getHousehold().getId();
        vehicle.setHousehold(household);
        vehicle.setLicensePlate(plate);
        vehicle.setType(request.type());
        if (request.registeredDate() != null) {
            vehicle.setRegisteredDate(request.registeredDate());
        }
        Vehicle saved = vehicles.save(vehicle);
        history.recordAction("Vehicle", id, "UPDATE",
                "licensePlate: " + oldPlate + " -> " + saved.getLicensePlate()
                        + "; type: " + oldType + " -> " + saved.getType()
                        + "; household: " + oldHousehold + " -> " + household.getId());
        return respond(saved);
    }

    /** UC048 kênh cư dân: sửa biển số/loại phương tiện khi còn chờ xác minh (của hộ mình). */
    public VehicleResponse residentUpdate(Integer id, VehicleRequest request) {
        Vehicle vehicle = load(id);
        // C2 (UC048): sửa đăng ký chờ trên phiên bản cũ bị chặn.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(request.version(), vehicle.getVersion(), "Vehicle");
        requireOwnedByCaller(vehicle);
        if (vehicle.getStatus() != VehicleStatus.PENDING_VERIFICATION) {
            throw new InvalidRequestException(
                    "Residents can only edit a vehicle awaiting verification; contact the board for a sending vehicle");
        }
        String plate = LicensePlateValidator.raw(request.licensePlate());
        String plateKey = LicensePlateValidator.key(plate);
        requirePlateAvailable(plateKey, id);
        if (!plateKey.equals(LicensePlateValidator.key(vehicle.getLicensePlate()))) {
            requirePlateHistoryConfirmed(plateKey, id, request.confirmPlateHistory());
        }
        String oldPlate = vehicle.getLicensePlate();
        VehicleType oldType = vehicle.getType();
        vehicle.setLicensePlate(plate);
        vehicle.setType(request.type());
        if (request.registeredDate() != null) {
            vehicle.setRegisteredDate(request.registeredDate());
        }
        Vehicle saved = vehicles.save(vehicle);
        history.recordAction("Vehicle", id, "RESIDENT_UPDATE",
                "licensePlate: " + oldPlate + " -> " + saved.getLicensePlate()
                        + "; type: " + oldType + " -> " + saved.getType());
        return respond(saved);
    }

    /** UC048 kênh cư dân: tự huỷ đăng ký khi còn chờ xác minh, lý do không bắt buộc ≤500. */
    public VehicleResponse residentCancel(Integer id, String reason) {
        Vehicle vehicle = load(id);
        requireOwnedByCaller(vehicle);
        return cancelRegistration(id, reason, false);
    }

    /** UC048 kênh cư dân: ngừng gửi xe đang gửi của hộ mình (bị khóa nếu phí xe đã phát sinh). */
    public VehicleResponse residentStopSending(Integer id, String reason) {
        Vehicle vehicle = load(id);
        requireOwnedByCaller(vehicle);
        return stopSending(id, reason);
    }

    /** UC048 kênh cư dân: gắn/đổi vị trí gửi cho xe đang gửi của hộ mình. */
    public VehicleResponse residentAssignParkingSlot(Integer id, Integer slotId) {
        Vehicle vehicle = load(id);
        requireOwnedByCaller(vehicle);
        return assignParkingSlot(id, slotId);
    }

    /** UC048 kênh cư dân: gỡ vị trí gửi (giải phóng ngay) của xe đang gửi thuộc hộ mình. */
    public VehicleResponse residentUnassignParkingSlot(Integer id) {
        Vehicle vehicle = load(id);
        requireOwnedByCaller(vehicle);
        if (vehicle.getStatus() != VehicleStatus.SENDING) {
            throw new InvalidRequestException("Only a sending vehicle can release a parking slot");
        }
        return unassignParkingSlot(id);
    }

    /**
     * UC046 bước 6: BQT xem mọi phương tiện; cư dân chỉ phương tiện của hộ mình tại thời điểm xem
     * (hồ sơ đã kết thúc cư trú thì ngoài phạm vi, luồng 6a — không tiết lộ thông tin hộ khác).
     */
    @Transactional(readOnly = true)
    public VehicleResponse getById(Integer id) {
        Vehicle vehicle = load(id);
        if (!isAdminCaller()) {
            requireOwnedByCaller(vehicle);
        }
        return ResponseMappers.toVehicleResponse(vehicle);
    }

    @Transactional(readOnly = true)
    public Page<VehicleResponse> listAll(Pageable pageable) {
        return vehicles.findAll(pageable).map(this::respond);
    }

    /** UC046: tra cứu theo trạng thái/loại/biển đã chuẩn hoá; sắp xếp biển tăng dần rồi ngày đăng ký giảm dần áp ở UI/service lịch cũ giữ nguyên phân trang. */
    @Transactional(readOnly = true)
    public List<VehicleResponse> search(VehicleStatus status, VehicleType type, String plateKeyword) {
        return search(status, type, plateKeyword, null, null);
    }

    /**
     * UC046 kênh BQT: lọc thêm theo hộ (số căn khớp chứa, chủ hộ không dấu — kể cả hộ đã kết thúc
     * cư trú để đối chiếu xe cũ). Từ khoá biển: ký tự ngoài [A-Za-z0-9 khoảng trắng -] hoặc sau
     * chuẩn hoá dài hơn 15 ký tự thì báo lỗi (luồng 4c); chỉ gồm khoảng trắng/dấu gạch ngang
     * (chuẩn hoá thành rỗng) thì không lọc theo biển.
     */
    @Transactional(readOnly = true)
    public List<VehicleResponse> search(VehicleStatus status, VehicleType type, String plateKeyword,
                                        String apartmentNumber, String headName) {
        String plate = normalizePlateKeyword(plateKeyword);
        return vehicles.findAll().stream()
                .filter(v -> status == null || v.getStatus() == status)
                .filter(v -> type == null || v.getType() == type)
                .filter(v -> plate == null || LicensePlateValidator.key(v.getLicensePlate()).contains(plate))
                .filter(v -> apartmentNumber == null || apartmentNumber.isBlank()
                        || (v.getHousehold() != null && v.getHousehold().getApartmentNumber() != null
                                && v.getHousehold().getApartmentNumber().toLowerCase(java.util.Locale.ROOT)
                                        .contains(apartmentNumber.trim().toLowerCase(java.util.Locale.ROOT))))
                .filter(v -> headName == null || headName.isBlank()
                        || (v.getHousehold() != null
                                && com.bluemoon.apartment.common.validation.TextSearch
                                        .containsNormalized(v.getHousehold().getOwnerName(), headName)))
                .sorted(java.util.Comparator.comparing(
                                (Vehicle v) -> LicensePlateValidator.key(v.getLicensePlate()))
                        .thenComparing(Vehicle::getRegisteredDate,
                                java.util.Comparator.nullsLast(java.util.Comparator.reverseOrder())))
                .map(this::respond)
                .toList();
    }

    /** UC046 kênh cư dân: chỉ phương tiện của hộ mình (suy từ tài khoản → hồ sơ → hộ, còn cư trú). */
    @Transactional(readOnly = true)
    public List<VehicleResponse> searchMine(VehicleStatus status, VehicleType type, String plateKeyword) {
        String plate = normalizePlateKeyword(plateKeyword);
        Household mine = currentResidentHousehold();
        return vehicles.findAll().stream()
                .filter(v -> v.getHousehold() != null && mine.getId().equals(v.getHousehold().getId()))
                .filter(v -> status == null || v.getStatus() == status)
                .filter(v -> type == null || v.getType() == type)
                .filter(v -> plate == null || LicensePlateValidator.key(v.getLicensePlate()).contains(plate))
                .sorted(java.util.Comparator.comparing(
                                (Vehicle v) -> LicensePlateValidator.key(v.getLicensePlate()))
                        .thenComparing(Vehicle::getRegisteredDate,
                                java.util.Comparator.nullsLast(java.util.Comparator.reverseOrder())))
                .map(this::respond)
                .toList();
    }

    static String normalizePlateKeyword(String plateKeyword) {
        if (plateKeyword == null || plateKeyword.isBlank()) {
            return null;
        }
        if (!plateKeyword.matches("[A-Za-z0-9\\s-]+")) {
            throw new InvalidRequestException(
                    "License plate keyword may only contain letters, digits, spaces and hyphens");
        }
        String normalized = plateKeyword.trim().toUpperCase(java.util.Locale.ROOT).replaceAll("[\\s-]", "");
        if (normalized.isEmpty()) {
            return null;
        }
        if (normalized.length() > 15) {
            throw new InvalidRequestException("License plate keyword must not exceed 15 characters after normalization");
        }
        return normalized;
    }

    private boolean isAdminCaller() {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority())
                        || "ROLE_SUPER_ADMIN".equals(a.getAuthority()));
    }

    private Household currentResidentHousehold() {
        org.springframework.security.core.Authentication authentication =
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getName())) {
            throw new InvalidRequestException("Resident account is required for this action");
        }
        AppUser user = users.findByUsername(authentication.getName())
                .orElseThrow(() -> new InvalidRequestException("Resident account is required for this action"));
        if (user.getResident() == null || user.getResident().getHousehold() == null) {
            throw new InvalidRequestException("Account is not linked to a household");
        }
        if (!residency.isResiding(user.getResident().getId())) {
            throw new InvalidRequestException("Residency of this household has ended");
        }
        return user.getResident().getHousehold();
    }

    @Transactional(readOnly = true)
    public Page<VehicleResponse> listByHousehold(Integer householdId, Pageable pageable) {
        return vehicles.findAllByHouseholdId(householdId, pageable)
                .map(this::respond);
    }

    /**
     * Phạm vi cư dân (BR-NV05-01, khung NV02 BR-NV02-03): tài khoản → hồ sơ Cư dân → hộ tại thời
     * điểm thao tác; hồ sơ đã kết thúc cư trú/chuyển đi thì hộ cũ ngoài phạm vi.
     */
    private Household requireCallerHousehold(Integer householdId) {
        org.springframework.security.core.Authentication authentication =
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getName())) {
            throw new InvalidRequestException("Resident account is required for this action");
        }
        AppUser user = users.findByUsername(authentication.getName())
                .orElseThrow(() -> new InvalidRequestException("Resident account is required for this action"));
        if (user.getResident() == null || user.getResident().getHousehold() == null) {
            throw new InvalidRequestException("Account is not linked to a household");
        }
        Integer residentHouseholdId = user.getResident().getHousehold().getId();
        if (!residentHouseholdId.equals(householdId)) {
            throw new InvalidRequestException("Vehicle does not belong to your household");
        }
        if (!residency.isResiding(user.getResident().getId())) {
            throw new InvalidRequestException("Residency of this household has ended");
        }
        return user.getResident().getHousehold();
    }

    private void requireOwnedByCaller(Vehicle vehicle) {
        requireCallerHousehold(vehicle.getHousehold().getId());
    }

    private Household requireActiveHousehold(Integer householdId) {
        Household household = households.findById(householdId)
                .orElseThrow(() -> new EntityNotFoundException("Household not found"));
        if (household.getStatus() == HouseholdStatus.ENDED) {
            throw new InvalidRequestException("Household has ended");
        }
        return household;
    }

    /** UC047 bước 4/6: vị trí chọn phải còn dùng và chưa có xe đang gửi nào gắn (1-1). */
    private ParkingSlot requireFreeSlot(Integer slotId, Integer excludeVehicleId) {
        ParkingSlot slot = slots.findById(slotId)
                .orElseThrow(() -> new EntityNotFoundException("Parking slot not found with id: " + slotId));
        if (Boolean.TRUE.equals(slot.getStopped())) {
            throw new InvalidRequestException("Parking slot has been stopped");
        }
        boolean occupied = vehicles.findAllByParkingSlotId(slotId).stream()
                .anyMatch(v -> (excludeVehicleId == null || !v.getId().equals(excludeVehicleId))
                        && v.getStatus() == VehicleStatus.SENDING);
        if (occupied) {
            throw new InvalidRequestException("Parking slot is already assigned to another vehicle");
        }
        return slot;
    }

    /** Biển đã chuẩn hoá từng thuộc phương tiện đã ngừng gửi/đã huỷ đăng ký nào (loại trừ chính xe đang sửa). */
    private boolean hasPlateHistory(String normalizedPlate, Integer excludeId) {
        return vehicles.findAll().stream()
                .anyMatch(v -> (excludeId == null || !v.getId().equals(excludeId))
                        && (v.getStatus() == VehicleStatus.STOPPED || v.getStatus() == VehicleStatus.CANCELLED)
                        && LicensePlateValidator.key(v.getLicensePlate()).equals(normalizedPlate));
    }

    /**
     * UC047 bước 4/4b + UC048 bước 4: biển chỉ từng thuộc xe đã ngừng/đã huỷ thì không chặn —
     * yêu cầu xác nhận tiếp tục (bước 5) bằng cờ confirmPlateHistory; chưa xác nhận thì báo
     * cảnh báo PLATE_HISTORY_WARNING để client hỏi người dùng rồi gửi lại kèm xác nhận.
     */
    private void requirePlateHistoryConfirmed(String normalizedPlate, Integer excludeId, Boolean confirmed) {
        if (hasPlateHistory(normalizedPlate, excludeId) && !Boolean.TRUE.equals(confirmed)) {
            throw new InvalidRequestException(
                    "PLATE_HISTORY_WARNING: License plate từng thuộc phương tiện đã ngừng gửi/đã huỷ đăng ký; "
                            + "xac nhan de tiep tuc luu");
        }
    }

    /** BR-NV05-02: trùng biển tính theo khoá đối chiếu trên biển thô đã lưu (chỉ xe đang gửi/đang chờ). */
    private void requirePlateAvailable(String plateKey, Integer excludeId) {
        if (excludeId != null) {
            Vehicle self = vehicles.findById(excludeId).orElse(null);
            if (self != null && plateKey.equals(LicensePlateValidator.key(self.getLicensePlate()))) {
                return;
            }
        }
        boolean duplicate = vehicles.findAll().stream()
                .anyMatch(v -> (excludeId == null || !v.getId().equals(excludeId))
                        && (v.getStatus() == VehicleStatus.SENDING
                                || v.getStatus() == VehicleStatus.PENDING_VERIFICATION)
                        && plateKey.equals(LicensePlateValidator.key(v.getLicensePlate())));
        if (duplicate) {
            throw new InvalidRequestException("License plate already exists");
        }
    }

    private void requireNoIssuedVehicleFee(Vehicle vehicle) {
        if (hasIssuedVehicleFee(vehicle)) {
            throw new InvalidRequestException(
                    "Vehicle has already generated a parking fee item; only stop sending is available");
        }
    }

    /** UC048 bước 2: xe đã phát sinh Khoản thu phí gửi xe trong đợt đã phát hành/đã đóng chưa. */
    private boolean hasIssuedVehicleFee(Vehicle vehicle) {
        if (vehicle.getHousehold() == null) return false;
        java.util.regex.Pattern plateToken = vehicle.getLicensePlate() == null ? null
                : java.util.regex.Pattern.compile("(?<![A-Z0-9-])" + java.util.regex.Pattern.quote(vehicle.getLicensePlate()) + "(?![A-Z0-9-])",
                        java.util.regex.Pattern.CASE_INSENSITIVE);
        return feeCollections.findAllByHouseholdId(vehicle.getHousehold().getId()).stream()
                .filter(c -> Boolean.FALSE.equals(c.getVoided()))
                .filter(c -> c.getFeeBatch() != null
                        && (c.getFeeBatch().getStatus() == FeeBatchStatus.ISSUED
                                || c.getFeeBatch().getStatus() == FeeBatchStatus.CLOSED))
                .map(c -> c.getBasisDescription() == null ? "" : c.getBasisDescription())
                .anyMatch(basis -> basisMatchesVehicle(basis, vehicle, plateToken));
    }

    private boolean basisMatchesVehicle(String basis, Vehicle vehicle, java.util.regex.Pattern plateToken) {
        // Căn cứ cũ (trước khi đổi định dạng): "Vehicles of household [id1,id2] x ..."
        if (basis.startsWith("Vehicles of household [")) {
            String ids = basis.substring(basis.indexOf('[') + 1, basis.indexOf(']'));
            for (String id : ids.split(",")) {
                if (id.trim().equals(vehicle.getId().toString())) return true;
            }
            return false;
        }
        // Căn cứ mới: "<biển số> (xe máy|ô tô) <giá> ₫; ..."
        return plateToken != null && plateToken.matcher(basis).find();
    }

    /** UC048 bước 2: kèm cờ đã phát sinh phí để giao diện khóa Hủy đăng ký sai đúng lúc. */
    private VehicleResponse respond(Vehicle vehicle) {
        var base = ResponseMappers.toVehicleResponse(vehicle);
        return new VehicleResponse(base.id(), base.householdId(), base.licensePlate(), base.type(),
                base.registeredDate(), base.isActive(), base.createdBy(), base.createdAt(), base.status(),
                base.statusReason(), base.parkingSlotId(), base.parkingSlotCode(), base.apartmentNumber(),
                base.householdHeadName(), base.householdEnded(), base.statusChangedAt(), base.version(),
                hasIssuedVehicleFee(vehicle));
    }


    private void changeStatus(Vehicle vehicle, VehicleStatus status, String reason) {
        vehicle.setStatus(status);
        vehicle.setStatusReason(reason);
        vehicle.setStatusChangedAt(LocalDateTime.now());
    }

    private String requireReason(String reason, String message) {
        if (reason == null || reason.isBlank()) {
            throw new InvalidRequestException(message);
        }
        return trimReason(reason);
    }

    private String trimReason(String reason) {
        if (reason == null) {
            return null;
        }
        String trimmed = reason.trim();
        if (trimmed.length() > 500) {
            throw new InvalidRequestException("Reason must not exceed 500 characters");
        }
        return trimmed.isEmpty() ? null : trimmed;
    }

    private Vehicle load(Integer id) {
        return vehicles.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Vehicle not found"));
    }
}
