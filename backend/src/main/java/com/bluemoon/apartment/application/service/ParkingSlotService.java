package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ParkingSlotRequest;
import com.bluemoon.apartment.api.response.ParkingSlotResponse;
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

    public ParkingSlotService(ParkingSlotRepository slots, VehicleRepository vehicles) {
        this.slots = slots;
        this.vehicles = vehicles;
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
        slot.setArea(trimLength(request.area(), "Area"));
        slot.setDescription(trimLength(request.description(), "Description"));
        return toResponse(slots.save(slot));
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
        return toResponse(slots.save(slot));
    }

    @Transactional(readOnly = true)
    public ParkingSlotResponse getById(Integer id) {
        return toResponse(load(id));
    }

    @Transactional(readOnly = true)
    public List<ParkingSlotResponse> list(Boolean onlyFree) {
        return slots.findAll().stream()
                .filter(s -> onlyFree == null || !Boolean.TRUE.equals(onlyFree)
                        || (!Boolean.TRUE.equals(s.getStopped()) && currentVehicle(s.getId()) == null))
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
        return new ParkingSlotResponse(slot.getId(), slot.getCode(), slot.getArea(), slot.getDescription(),
                slot.getStopped(), current != null && !Boolean.TRUE.equals(slot.getStopped()),
                current == null ? null : current.getId(), slot.getCreatedAt());
    }
}
