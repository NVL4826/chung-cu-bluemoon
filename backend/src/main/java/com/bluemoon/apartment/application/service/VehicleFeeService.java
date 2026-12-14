package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.VehicleFeeRequest;
import com.bluemoon.apartment.api.response.VehicleFeeResponse;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.entity.VehicleFee;
import com.bluemoon.apartment.domain.entity.VehicleFeeConfig;
import com.bluemoon.apartment.domain.repository.VehicleFeeConfigRepository;
import com.bluemoon.apartment.domain.repository.VehicleFeeRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.TicketType;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.List;

@Service
@Transactional
public class VehicleFeeService {
    private final VehicleFeeRepository fees;
    private final VehicleRepository vehicles;
    private final VehicleFeeConfigRepository configs;
    private final AccountScope accountScope;

    public VehicleFeeService(VehicleFeeRepository fees, VehicleRepository vehicles,
                             VehicleFeeConfigRepository configs) {
        this(fees, vehicles, configs, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public VehicleFeeService(VehicleFeeRepository fees, VehicleRepository vehicles,
                             VehicleFeeConfigRepository configs, AccountScope accountScope) {
        this.fees = fees;
        this.vehicles = vehicles;
        this.configs = configs;
        this.accountScope = accountScope;
    }

    /** Cư dân (USER không phải BQT): truy vấn phí xe thu hẹp về hộ của tài khoản; BQT xem mọi hộ. */
    private boolean residentScoped() {
        return accountScope != null && !accountScope.isAdmin();
    }

    private void requireVehicleAccess(Vehicle vehicle) {
        if (residentScoped()) {
            accountScope.requireHouseholdAccess(vehicle.getHousehold().getId());
        }
    }

    @Transactional(readOnly = true)
    public Page<VehicleFeeResponse> listAll(Pageable pageable) {
        if (!residentScoped()) {
            return fees.findAll(pageable).map(ResponseMappers::toVehicleFeeResponse);
        }
        List<Integer> ownVehicleIds = vehicles
                .findAllByHouseholdId(accountScope.requireHousehold().getId())
                .stream().map(Vehicle::getId).toList();
        if (ownVehicleIds.isEmpty()) {
            return new PageImpl<>(List.of(), pageable, 0);
        }
        return fees.findAllByVehicleIdIn(ownVehicleIds, pageable).map(ResponseMappers::toVehicleFeeResponse);
    }

    @Transactional(readOnly = true)
    public Page<VehicleFeeResponse> listByVehicle(Integer vehicleId, Pageable pageable) {
        requireVehicleAccess(loadVehicle(vehicleId));
        return fees.findAllByVehicleId(vehicleId, pageable).map(ResponseMappers::toVehicleFeeResponse);
    }

    @Transactional(readOnly = true)
    public Page<VehicleFeeResponse> listByVehicleAndMonth(Integer vehicleId, String monthYear, Pageable pageable) {
        requireVehicleAccess(loadVehicle(vehicleId));
        return fees.findAllByVehicleIdAndMonthYear(vehicleId, monthYear, pageable)
                .map(ResponseMappers::toVehicleFeeResponse);
    }

    @Transactional(readOnly = true)
    public VehicleFeeResponse getById(Integer id) {
        VehicleFee fee = load(id);
        requireVehicleAccess(fee.getVehicle());
        return ResponseMappers.toVehicleFeeResponse(fee);
    }

    public VehicleFeeResponse create(VehicleFeeRequest request) {
        Vehicle vehicle = loadVehicle(request.vehicleId());
        TicketType ticketType = parseTicketType(request.ticketType());
        VehicleFeeConfig config = requireConfig(vehicle.getType(), ticketType);

        VehicleFee fee = VehicleFee.builder()
                .vehicle(vehicle)
                .monthYear(request.monthYear())
                .ticketType(ticketType)
                .amount(config.getPrice())
                .isPaid(false)
                .build();

        if (ticketType == TicketType.MONTHLY) {
            YearMonth month = parseMonthYear(request.monthYear());
            fee.setValidFrom(month.atDay(1));
            fee.setValidTo(month.atEndOfMonth());
        } else if (ticketType == TicketType.DAILY && request.day() != null) {
            LocalDate day = parseDay(request.day());
            fee.setDay(day);
            fee.setValidFrom(day);
            fee.setValidTo(day);
        }
        return ResponseMappers.toVehicleFeeResponse(fees.save(fee));
    }

    public VehicleFeeResponse createDayTicket(VehicleFeeRequest request) {
        Vehicle vehicle = loadVehicle(request.vehicleId());
        VehicleFeeConfig config = requireConfig(vehicle.getType(), TicketType.DAILY);

        if (request.day() == null || request.day().isBlank()) {
            throw new InvalidRequestException("Day is required for daily ticket");
        }
        LocalDate day = parseDay(request.day());
        VehicleFee fee = VehicleFee.builder()
                .vehicle(vehicle)
                .ticketType(TicketType.DAILY)
                .amount(config.getPrice())
                .day(day)
                .validFrom(day)
                .validTo(day)
                .isPaid(false)
                .build();
        return ResponseMappers.toVehicleFeeResponse(fees.save(fee));
    }

    public VehicleFeeResponse renewMonthly(Integer id) {
        VehicleFee oldFee = load(id);
        if (oldFee.getTicketType() != TicketType.MONTHLY) {
            throw new InvalidRequestException("Only monthly tickets can be renewed");
        }
        VehicleFeeConfig config = requireConfig(oldFee.getVehicle().getType(), TicketType.MONTHLY);

        YearMonth next = parseMonthYear(oldFee.getMonthYear()).plusMonths(1);
        VehicleFee renewed = VehicleFee.builder()
                .vehicle(oldFee.getVehicle())
                .ticketType(TicketType.MONTHLY)
                .amount(config.getPrice())
                .monthYear(String.format("%04d-%02d", next.getYear(), next.getMonthValue()))
                .validFrom(next.atDay(1))
                .validTo(next.atEndOfMonth())
                .isPaid(false)
                .build();
        return ResponseMappers.toVehicleFeeResponse(fees.save(renewed));
    }

    public VehicleFeeResponse update(Integer id, VehicleFeeRequest request) {
        VehicleFee fee = load(id);
        // VF-05: không chuyển khoản phí sang xe khác khi sửa; loại vé/ngày không đổi được sau khi lập.
        if (request.vehicleId() != null && !request.vehicleId().equals(fee.getVehicle().getId())) {
            throw new InvalidRequestException("Vehicle of an existing fee item cannot be changed");
        }
        if (request.monthYear() != null) {
            fee.setMonthYear(request.monthYear());
        }
        return ResponseMappers.toVehicleFeeResponse(fees.save(fee));
    }

    /** PAY-01: huỷ ghi nhận đã trả sai kèm lý do bắt buộc (giữ vết trên bản ghi). */
    public VehicleFeeResponse unmarkPaid(Integer id, String reason) {
        VehicleFee fee = load(id);
        if (!Boolean.TRUE.equals(fee.getIsPaid())) {
            throw new InvalidRequestException("Fee item is not paid");
        }
        if (reason == null || reason.isBlank() || reason.trim().length() > 500) {
            throw new InvalidRequestException("Cancel reason is required (max 500 characters)");
        }
        fee.setIsPaid(false);
        fee.setPaidDate(null);
        fee.setCancelReason(reason.trim());
        return ResponseMappers.toVehicleFeeResponse(fees.save(fee));
    }

    public void delete(Integer id) {
        if (!fees.existsById(id)) {
            throw new EntityNotFoundException("Vehicle fee not found with id: " + id);
        }
        fees.deleteById(id);
    }

    public VehicleFeeResponse markPaid(Integer id) {
        VehicleFee fee = load(id);
        fee.setIsPaid(true);
        fee.setPaidDate(LocalDate.now());
        return ResponseMappers.toVehicleFeeResponse(fees.save(fee));
    }

    private VehicleFee load(Integer id) {
        return fees.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Vehicle fee not found with id: " + id));
    }

    private Vehicle loadVehicle(Integer vehicleId) {
        return vehicles.findById(vehicleId)
                .orElseThrow(() -> new EntityNotFoundException("Vehicle not found with id: " + vehicleId));
    }

    private VehicleFeeConfig requireConfig(VehicleType vehicleType, TicketType ticketType) {
        return configs.findByVehicleTypeAndTicketType(vehicleType, ticketType)
                .orElseThrow(() -> new InvalidRequestException(
                        "No fee config for this vehicle type and ticket type"));
    }

    private TicketType parseTicketType(String raw) {
        try {
            return TicketType.valueOf(raw);
        } catch (IllegalArgumentException | NullPointerException ex) {
            throw new InvalidRequestException("Invalid ticket type: " + raw);
        }
    }

    private YearMonth parseMonthYear(String raw) {
        try {
            return YearMonth.parse(raw);
        } catch (DateTimeParseException | NullPointerException ex) {
            throw new InvalidRequestException("Month year must be in yyyy-MM format");
        }
    }

    private LocalDate parseDay(String raw) {
        try {
            return LocalDate.parse(raw);
        } catch (DateTimeParseException ex) {
            throw new InvalidRequestException("Day must be in yyyy-MM-dd format");
        }
    }
}
