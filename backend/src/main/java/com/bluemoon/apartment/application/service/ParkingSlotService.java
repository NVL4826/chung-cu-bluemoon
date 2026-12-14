package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ParkingSlotRequest;
import com.bluemoon.apartment.api.response.ParkingSlotResponse;
import com.bluemoon.apartment.api.response.VehicleBySlotView;
import com.bluemoon.apartment.common.validation.TextSearch;
import com.bluemoon.apartment.api.response.VehicleResponse;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.DuplicateDataException;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.ParkingSlot;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.repository.ParkingSlotRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.VehicleStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;

/**
 * Vị trí gửi xe (SRS NV05/UC049-050): mã tối đa 20 ký tự không trùng toàn hệ thống sau trim,
 * khu vực/mô tả tối đa 200; sửa mã chỉ khi chưa từng gắn xe; ngừng dùng là cuối (terminal)
 * và bị chặn khi còn xe đang gửi gắn.
 */
@Service
@Transactional
public class ParkingSlotService {
    private final ParkingSlotRepository slots;
    private final VehicleRepository vehicles;
    private final HistoryRecordService history;

    public ParkingSlotService(ParkingSlotRepository slots, VehicleRepository vehicles) {
        this(slots, vehicles, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public ParkingSlotService(ParkingSlotRepository slots, VehicleRepository vehicles,
                              HistoryRecordService history) {
        this.slots = slots;
        this.vehicles = vehicles;
        this.history = history;
    }

    /** C1: ghi vết vị trí gửi xe (UC049) kèm giá trị cũ → mới khi sửa. */
    private void record(ParkingSlot slot, String actionType, String details) {
        if (history != null && slot != null && slot.getId() != null) {
            history.recordAction("ParkingSlot", slot.getId(), actionType, details);
        }
    }

    public ParkingSlotResponse create(ParkingSlotRequest request) {
        String code = requireCode(request.code());
        if (slots.existsByCodeIgnoreCase(code)) {
            throw new DuplicateDataException("Parking slot code already exists");
        }
        ParkingSlot saved = slots.save(ParkingSlot.builder()
                .code(code)
                .area(trimLength(request.area(), "Area"))
                .description(trimLength(request.description(), "Description"))
                .stopped(false)
                .createdBy(CurrentUser.currentUsername())
                .build());
        record(saved, "CREATE", "code: -> " + code + "; area: -> " + saved.getArea());
        return toResponse(saved);
    }

    public ParkingSlotResponse update(Integer id, ParkingSlotRequest request) {
        ParkingSlot slot = load(id);
        String code = requireCode(request.code());
        // UC049: vị trí đã ngừng dùng vẫn sửa được khu vực/mô tả; chỉ khoá mã vị trí.
        if (Boolean.TRUE.equals(slot.getStopped()) && !code.equalsIgnoreCase(slot.getCode())) {
            throw new InvalidRequestException("Code of a stopped parking slot cannot be changed");
        }
        if (!code.equalsIgnoreCase(slot.getCode())) {
            if (Boolean.TRUE.equals(slot.getEverAssigned())) {
                throw new InvalidRequestException("Parking slot code cannot be changed after it was assigned");
            }
            if (slots.existsByCodeIgnoreCase(code)) {
                throw new DuplicateDataException("Parking slot code already exists");
            }
            slot.setCode(code);
        }
        String oldCode = slot.getCode();
        String oldArea = slot.getArea();
        String oldDescription = slot.getDescription();
        slot.setArea(trimLength(request.area(), "Area"));
        slot.setDescription(trimLength(request.description(), "Description"));
        ParkingSlot saved = slots.save(slot);
        record(saved, "UPDATE", "code: " + oldCode + " -> " + saved.getCode()
                + "; area: " + oldArea + " -> " + saved.getArea()
                + "; description: " + oldDescription + " -> " + saved.getDescription());
        return toResponse(saved);
    }

    public ParkingSlotResponse stopUsing(Integer id) {
        ParkingSlot slot = load(id);
        if (Boolean.TRUE.equals(slot.getStopped())) {
            throw new InvalidRequestException("Parking slot has already been stopped");
        }
        if (currentVehicle(slot.getId()) != null) {
            throw new InvalidRequestException("Parking slot still has a sending vehicle assigned");
        }
        slot.setStopped(true);
        ParkingSlot saved = slots.save(slot);
        record(saved, "STOP_USING", "stopped: false -> true");
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public ParkingSlotResponse getById(Integer id) {
        return toResponse(load(id));
    }

    /** UC050: sắp theo mã vị trí tăng dần (theo chuỗi); chỉ vị trí trống khi onlyFree. */
    @Transactional(readOnly = true)
    public List<ParkingSlotResponse> list(Boolean onlyFree) {
        return list(null, onlyFree);
    }

    /** UC050: lọc mã vị trí chứa chuỗi (trim, không phân biệt hoa/thường) và chỉ vị trí trống; sắp mã tăng dần. */
    @Transactional(readOnly = true)
    public List<ParkingSlotResponse> list(String code, Boolean onlyFree) {
        return slots.findAll().stream()
                .filter(s -> TextSearch.containsIgnoreCase(s.getCode(), code))
                .filter(s -> onlyFree == null || !Boolean.TRUE.equals(onlyFree)
                        || (!Boolean.TRUE.equals(s.getStopped()) && currentVehicle(s.getId()) == null))
                .sorted(Comparator.comparing(ParkingSlot::getCode, String.CASE_INSENSITIVE_ORDER))
                .map(this::toResponse)
                .toList();
    }

    /** UC050: phương tiện đang gửi theo vị trí (trống thì rỗng). */
    @Transactional(readOnly = true)
    public VehicleResponse vehicleBySlot(Integer slotId) {
        load(slotId);
        Vehicle vehicle = currentVehicle(slotId);
        return vehicle == null ? null : ResponseMappers.toVehicleResponse(vehicle);
    }

    /** UC050 bước 4: vị trí kèm phương tiện đang gửi (kèm số căn/chủ hộ của xe); vị trí đã ngừng không có xe gắn. */
    @Transactional(readOnly = true)
    public VehicleBySlotView vehicleBySlotView(Integer slotId) {
        ParkingSlot slot = load(slotId);
        Vehicle vehicle = Boolean.TRUE.equals(slot.getStopped()) ? null : currentVehicle(slotId);
        return new VehicleBySlotView(toResponse(slot),
                vehicle == null ? null : ResponseMappers.toVehicleResponse(vehicle));
    }

    private Vehicle currentVehicle(Integer slotId) {
        return vehicles.findAllByParkingSlotId(slotId).stream()
                .filter(v -> v.getStatus() == VehicleStatus.SENDING
                        || (v.getStatus() == null && Boolean.TRUE.equals(v.getIsActive())))
                .findFirst()
                .orElse(null);
    }

    private ParkingSlot load(Integer id) {
        return slots.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Parking slot not found with id: " + id));
    }

    private String requireCode(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new InvalidRequestException("Slot code is required");
        }
        String code = raw.trim();
        if (code.length() > 20) {
            throw new InvalidRequestException("Slot code must not exceed 20 characters");
        }
        return code;
    }

    private String trimLength(String raw, String field) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.length() > 200) {
            throw new InvalidRequestException(field + " must not exceed 200 characters");
        }
        return trimmed.isEmpty() ? null : trimmed;
    }

    private ParkingSlotResponse toResponse(ParkingSlot slot) {
        Vehicle current = currentVehicle(slot.getId());
        String occupancyStatus = Boolean.TRUE.equals(slot.getStopped()) ? "STOPPED"
                : current != null ? "OCCUPIED" : "EMPTY";
        return new ParkingSlotResponse(slot.getId(), slot.getCode(), slot.getArea(), slot.getDescription(),
                slot.getStopped(), current != null && !Boolean.TRUE.equals(slot.getStopped()),
                current == null ? null : current.getId(), slot.getCreatedAt(),
                occupancyStatus, current == null ? null : current.getLicensePlate(), slot.getEverAssigned());
    }
}
