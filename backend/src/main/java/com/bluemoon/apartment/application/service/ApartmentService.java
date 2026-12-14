package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ApartmentRequest;
import com.bluemoon.apartment.api.request.EndOwnershipRequest;
import com.bluemoon.apartment.api.request.OwnershipRequest;
import com.bluemoon.apartment.api.request.ReplaceOwnershipRequest;
import com.bluemoon.apartment.api.response.ApartmentResponse;
import com.bluemoon.apartment.api.response.OwnershipResponse;
import com.bluemoon.apartment.common.error.DuplicateDataException;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.validation.ContactValidator;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.Ownership;
import com.bluemoon.apartment.domain.repository.ApartmentRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.OwnershipRepository;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.OwnerType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Quản lý căn hộ và chủ sở hữu theo SRS NV01 (UC010-UC013):
 * mã căn hộ hệ thống sinh; số căn duy nhất toàn danh mục sau trim/không phân biệt hoa/thường;
 * diện tích không vượt quá 1.000 m2; căn hộ luôn có ít nhất một chủ đang hiệu lực nên
 * không kết thúc được chủ duy nhất (phải thay thế trước).
 */
@Service
@Transactional
public class ApartmentService {
    private static final double MAX_AREA_M2 = 1000.0;

    private final ApartmentRepository apartments;
    private final OwnershipRepository ownerships;
    private final HouseholdRepository households;

    public ApartmentService(ApartmentRepository apartments, OwnershipRepository ownerships,
                            HouseholdRepository households) {
        this.apartments = apartments;
        this.ownerships = ownerships;
        this.households = households;
    }

    public ApartmentResponse create(ApartmentRequest request) {
        String number = requireNumber(request.apartmentNumber());
        requireFloor(request.floor());
        requireArea(request.areaM2());
        if (apartments.existsByApartmentNumberIgnoreCase(number)) {
            throw new DuplicateDataException("Apartment number already exists");
        }
        Apartment saved = apartments.save(Apartment.builder()
                .code(newCode())
                .apartmentNumber(number)
                .floor(request.floor())
                .type(normalizeType(request.type()))
                .areaM2(request.areaM2())
                .createdBy(CurrentUser.currentUsername())
                .build());
        return toResponse(saved);
    }

    public ApartmentResponse update(Integer id, ApartmentRequest request) {
        Apartment apartment = load(id);
        String number = requireNumber(request.apartmentNumber());
        requireFloor(request.floor());
        requireArea(request.areaM2());
        if (!number.equalsIgnoreCase(apartment.getApartmentNumber())
                && apartments.existsByApartmentNumberIgnoreCase(number)) {
            throw new DuplicateDataException("Apartment number already exists");
        }
        apartment.setApartmentNumber(number);
        apartment.setFloor(request.floor());
        apartment.setType(normalizeType(request.type()));
        apartment.setAreaM2(request.areaM2());
        return toResponse(apartments.save(apartment));
    }

    @Transactional(readOnly = true)
    public ApartmentResponse getById(Integer id) {
        return toResponse(load(id));
    }

    @Transactional(readOnly = true)
    public Page<ApartmentResponse> list(int page, int size, Integer floor, String type, Boolean occupied) {
        if (size != 5 && size != 10 && size != 20) {
            throw new InvalidRequestException("Page size must be one of 5, 10, 20");
        }
        String typeFilter = type == null ? null : type.trim();
        List<ApartmentResponse> filtered = apartments.findAll().stream()
                .filter(a -> floor == null || floor.equals(a.getFloor()))
                .filter(a -> typeFilter == null || typeFilter.isEmpty()
                        || (a.getType() != null && a.getType().equalsIgnoreCase(typeFilter)))
                .sorted(Comparator.comparing(Apartment::getFloor, Comparator.nullsLast(Integer::compareTo))
                        .thenComparing(Apartment::getApartmentNumber, String.CASE_INSENSITIVE_ORDER))
                .map(this::toResponse)
                .filter(r -> occupied == null || r.occupied() == occupied)
                .toList();
        int from = Math.min(page * size, filtered.size());
        int to = Math.min(from + size, filtered.size());
        return new PageImpl<>(filtered.subList(from, to), PageRequest.of(page, size), filtered.size());
    }

    public OwnershipResponse addOwnership(Integer apartmentId, OwnershipRequest request) {
        Apartment apartment = load(apartmentId);
        LocalDate start = requireStartNotFuture(request.startDate());
        String name = requireName(request.name());
        requireNoDuplicateActiveOwner(apartmentId, name, null);
        Ownership saved = ownerships.save(Ownership.builder()
                .apartment(apartment)
                .ownerType(request.ownerType())
                .name(name)
                .phoneNumber(normalizePhone(request.ownerType(), request.phoneNumber()))
                .email(ContactValidator.normalizeEmail(request.email()))
                .startDate(start)
                .createdBy(CurrentUser.currentUsername())
                .build());
        return toOwnershipResponse(saved);
    }

    /** Sửa thông tin chủ đang hiệu lực (UC013 4d): không sinh thời kỳ mới, không đổi ngày hiệu lực. */
    public OwnershipResponse updateOwnership(Integer apartmentId, Integer ownershipId, OwnershipRequest request) {
        Ownership ownership = loadOwnership(apartmentId, ownershipId);
        if (ownership.getEndDate() != null) {
            throw new InvalidRequestException("Only an active ownership can be updated");
        }
        // UC013: loại chủ sở hữu không sửa được sau khi ghi nhận.
        if (request.ownerType() != null && ownership.getOwnerType() != null
                && request.ownerType() != ownership.getOwnerType()) {
            throw new InvalidRequestException("Owner type cannot be changed");
        }
        String name = requireName(request.name());
        requireNoDuplicateActiveOwner(apartmentId, name, ownershipId);
        ownership.setName(name);
        ownership.setPhoneNumber(normalizePhone(request.ownerType(), request.phoneNumber()));
        ownership.setEmail(ContactValidator.normalizeEmail(request.email()));
        return toOwnershipResponse(ownerships.save(ownership));
    }

    /** Kết thúc một đồng sở hữu (UC013 4e): chỉ khi căn hộ còn chủ đang hiệu lực khác. */
    public OwnershipResponse endOwnership(Integer apartmentId, Integer ownershipId, EndOwnershipRequest request) {
        Ownership ownership = loadOwnership(apartmentId, ownershipId);
        if (ownership.getEndDate() != null) {
            throw new InvalidRequestException("Ownership has already ended");
        }
        if (ownerships.countByApartmentIdAndEndDateIsNull(apartmentId) <= 1) {
            throw new InvalidRequestException("Cannot end the only active ownership; replace it first");
        }
        LocalDate end = request.endDate() == null ? LocalDate.now() : request.endDate();
        if (end.isBefore(ownership.getStartDate())) {
            throw new InvalidRequestException("End date must not be before start date");
        }
        // UC013: ngày kết thúc không trước ngày bắt đầu muộn nhất trong các chủ còn hiệu lực khác.
        java.util.Optional<LocalDate> latestRemainingStart = ownerships
                .findAllByApartmentIdAndEndDateIsNull(apartmentId).stream()
                .filter(o -> !o.getId().equals(ownershipId))
                .map(Ownership::getStartDate).filter(java.util.Objects::nonNull)
                .max(LocalDate::compareTo);
        if (latestRemainingStart.isPresent() && end.isBefore(latestRemainingStart.get())) {
            throw new InvalidRequestException(
                    "End date must not be before the latest start date of the remaining ownerships");
        }
        ownership.setEndDate(end);
        ownership.setEndReason(request.reason().trim());
        return toOwnershipResponse(ownerships.save(ownership));
    }

    /** Thay thế chủ sở hữu (UC013 4c): đóng thời kỳ cũ trước ngày hiệu lực của chủ mới trong cùng thao tác. */
    public OwnershipResponse replaceOwnership(Integer apartmentId, Integer ownershipId, ReplaceOwnershipRequest request) {
        Apartment apartment = load(apartmentId);
        Ownership old = loadOwnership(apartmentId, ownershipId);
        if (old.getEndDate() != null) {
            throw new InvalidRequestException("Ownership has already ended");
        }
        LocalDate start = requireStartNotFuture(request.startDate());
        // UC013: ngày hiệu lực của chủ mới được bằng ngày bắt đầu của chủ cũ.
        if (start.isBefore(old.getStartDate())) {
            throw new InvalidRequestException(
                    "Replacement start date must not be before the current ownership start date");
        }
        String name = requireName(request.name());
        requireNoDuplicateActiveOwner(apartmentId, name, ownershipId);
        old.setEndDate(start.equals(old.getStartDate()) ? start : start.minusDays(1));
        old.setEndReason(request.reason().trim());
        ownerships.save(old);
        Ownership saved = ownerships.save(Ownership.builder()
                .apartment(apartment)
                .ownerType(request.ownerType())
                .name(name)
                .phoneNumber(normalizePhone(request.ownerType(), request.phoneNumber()))
                .email(ContactValidator.normalizeEmail(request.email()))
                .startDate(start)
                .createdBy(CurrentUser.currentUsername())
                .build());
        return toOwnershipResponse(saved);
    }

    private Apartment load(Integer id) {
        return apartments.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Apartment not found with id: " + id));
    }

    private Ownership loadOwnership(Integer apartmentId, Integer ownershipId) {
        Ownership ownership = ownerships.findById(ownershipId)
                .orElseThrow(() -> new EntityNotFoundException("Ownership not found with id: " + ownershipId));
        if (!ownership.getApartment().getId().equals(apartmentId)) {
            throw new EntityNotFoundException("Ownership not found with id: " + ownershipId);
        }
        return ownership;
    }

    private String newCode() {
        String code;
        do {
            code = "CH-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        } while (apartments.findByCode(code).isPresent());
        return code;
    }

    private String requireNumber(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new InvalidRequestException("Apartment number cannot be empty");
        }
        return raw.trim();
    }

    /** UC010/UC012/UC013: tầng khi có giá trị phải ≥ 1 (tầng trệt vẫn ghi 1 theo SRS). */
    private void requireFloor(Integer floor) {
        if (floor != null && floor < 1) {
            throw new InvalidRequestException("Floor must be at least 1");
        }
    }

    private void requireArea(Double area) {
        if (area == null || area <= 0 || area > MAX_AREA_M2) {
            throw new InvalidRequestException("Area must be positive and not exceed 1000 m2");
        }
    }

    private String normalizeType(String type) {
        return type == null ? null : type.trim();
    }

    private String requireName(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new InvalidRequestException("Owner name cannot be empty");
        }
        return raw.trim();
    }

    private LocalDate requireStartNotFuture(LocalDate start) {
        if (start == null) {
            throw new InvalidRequestException("Start date cannot be null");
        }
        if (start.isAfter(LocalDate.now())) {
            throw new InvalidRequestException("Start date must not be in the future");
        }
        return start;
    }

    private String normalizePhone(OwnerType type, String phone) {
        return type == OwnerType.ORGANIZATION
                ? ContactValidator.normalizeOrganizationPhone(phone)
                : ContactValidator.normalizeIndividualPhone(phone);
    }

    private void requireNoDuplicateActiveOwner(Integer apartmentId, String name, Integer excludeId) {
        boolean duplicate = ownerships.findAllByApartmentIdAndEndDateIsNull(apartmentId).stream()
                .anyMatch(o -> !o.getId().equals(excludeId) && o.getName().equalsIgnoreCase(name));
        if (duplicate) {
            throw new DuplicateDataException("An active owner with this name already owns the apartment");
        }
    }

    private ApartmentResponse toResponse(Apartment apartment) {
        List<OwnershipResponse> active = ownerships.findAllByApartmentIdAndEndDateIsNull(apartment.getId())
                .stream().map(this::toOwnershipResponse).toList();
        List<OwnershipResponse> history = ownerships.findAllByApartmentIdOrderByStartDateDesc(apartment.getId())
                .stream().map(this::toOwnershipResponse).toList();
        boolean occupied = households.existsByApartmentIdAndStatus(apartment.getId(), HouseholdStatus.ACTIVE);
        return new ApartmentResponse(apartment.getId(), apartment.getCode(), apartment.getApartmentNumber(),
                apartment.getFloor(), apartment.getType(), apartment.getAreaM2(), occupied, active, history,
                apartment.getCreatedAt());
    }

    private OwnershipResponse toOwnershipResponse(Ownership o) {
        return new OwnershipResponse(o.getId(), o.getApartment().getId(), o.getOwnerType(), o.getName(),
                o.getPhoneNumber(), o.getEmail(), o.getStartDate(), o.getEndDate(), o.getEndReason(),
                o.getCreatedBy(), o.getCreatedAt());
    }
}
