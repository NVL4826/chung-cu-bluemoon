package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ApartmentRequest;
import com.bluemoon.apartment.api.request.EndOwnershipRequest;
import com.bluemoon.apartment.api.request.OwnershipRequest;
import com.bluemoon.apartment.api.request.ReplaceOwnershipRequest;
import com.bluemoon.apartment.api.response.ApartmentDetailResponse;
import com.bluemoon.apartment.api.response.ApartmentResponse;
import com.bluemoon.apartment.common.validation.TextSearch;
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
import com.bluemoon.apartment.domain.entity.Household;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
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
    private final HistoryRecordService history;

    public ApartmentService(ApartmentRepository apartments, OwnershipRepository ownerships,
                            HouseholdRepository households) {
        this(apartments, ownerships, households, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public ApartmentService(ApartmentRepository apartments, OwnershipRepository ownerships,
                            HouseholdRepository households, HistoryRecordService history) {
        this.apartments = apartments;
        this.ownerships = ownerships;
        this.households = households;
        this.history = history;
    }

    /** C1: ghi vết căn hộ/chủ sở hữu (UC012/UC013) kèm giá trị cũ → mới khi sửa. */
    private void record(String entityType, Integer entityId, String actionType, String details) {
        if (history != null && entityId != null) {
            history.recordAction(entityType, entityId, actionType, details);
        }
    }

    /**
     * UC012: thêm căn hộ kèm danh sách chủ sở hữu ban đầu (ít nhất một dòng khi gửi danh sách,
     * không trùng dòng theo loại + họ tên) — kiểm toàn bộ trước khi lưu và lưu nguyên tử cùng
     * giao dịch: căn hộ, sinh mã và mọi chủ sở hữu ban đầu cùng thành công hoặc cùng thất bại.
     */
    public ApartmentResponse create(ApartmentRequest request) {
        String number = requireNumber(request.apartmentNumber());
        requireFloor(request.floor());
        requireArea(request.areaM2());
        if (apartments.existsByApartmentNumberIgnoreCase(number)) {
            throw new DuplicateDataException("Apartment number already exists");
        }
        // UC012 Mục 1.3: chốt cách viết loại theo giá trị đã có trong danh mục (không phân biệt
        // hoa/thường sau cắt khoảng trắng; lấy cách viết của căn hộ đầu tiên theo thứ tự mặc định
        // tầng tăng dần rồi số căn tăng dần trong nhóm trùng).
        String type = canonicalType(normalizeType(request.type()));
        List<Ownership> preparedOwners = prepareInitialOwners(request);
        // Kiểm lại điều kiện ngay trước lưu (đồng thời): số căn có thể đã bị tạo bởi yêu cầu khác.
        if (apartments.existsByApartmentNumberIgnoreCase(number)) {
            throw new DuplicateDataException("Apartment number already exists");
        }
        Apartment saved = apartments.save(Apartment.builder()
                .code(newCode())
                .apartmentNumber(number)
                .floor(request.floor())
                .type(type)
                .areaM2(request.areaM2())
                .createdBy(CurrentUser.currentUsername())
                .build());
        for (Ownership owner : preparedOwners) {
            owner.setApartment(saved);
            ownerships.save(owner);
            record("Ownership", owner.getId(), "CREATE",
                    "name: -> " + owner.getName() + "; ownerType: -> " + owner.getOwnerType()
                            + "; startDate: -> " + owner.getStartDate());
        }
        record("Apartment", saved.getId(), "CREATE",
                "apartmentNumber: -> " + number + "; initialOwners: -> " + preparedOwners.size());
        return toResponse(saved);
    }

    private String canonicalType(String type) {
        if (type == null) {
            return null;
        }
        return apartments.findAll().stream()
                .filter(a -> a.getType() != null && a.getType().trim().equalsIgnoreCase(type))
                .sorted(Comparator.comparing(Apartment::getFloor, Comparator.nullsLast(Integer::compareTo))
                        .thenComparing(a -> a.getApartmentNumber() == null ? ""
                                : a.getApartmentNumber(), String.CASE_INSENSITIVE_ORDER))
                .map(Apartment::getType)
                .findFirst()
                .orElse(type);
    }

    /** Kiểm toàn bộ danh sách chủ sở hữu ban đầu trước khi lưu căn hộ (không lưu phần nào nếu lỗi). */
    private List<Ownership> prepareInitialOwners(ApartmentRequest request) {
        if (request.owners() == null) {
            return List.of();
        }
        if (request.owners().isEmpty()) {
            throw new InvalidRequestException("At least one initial owner is required");
        }
        Set<String> seen = new java.util.HashSet<>();
        List<Ownership> prepared = new java.util.ArrayList<>();
        for (OwnershipRequest owner : request.owners()) {
            if (owner == null || owner.ownerType() == null) {
                throw new InvalidRequestException("Initial owner type is required for each owner");
            }
            String name = requireName(owner.name());
            String key = owner.ownerType() + "|" + name.toLowerCase(Locale.ROOT);
            if (!seen.add(key)) {
                throw new InvalidRequestException("Duplicate initial owner: " + name);
            }
            LocalDate start = requireStartNotFuture(
                    request.ownerStartDate() != null ? request.ownerStartDate() : owner.startDate());
            prepared.add(Ownership.builder()
                    .ownerType(owner.ownerType())
                    .name(name)
                    .phoneNumber(normalizePhone(owner.ownerType(), owner.phoneNumber()))
                    .email(ContactValidator.normalizeEmail(owner.email()))
                    .startDate(start)
                    .createdBy(CurrentUser.currentUsername())
                    .build());
        }
        return prepared;
    }

    public ApartmentResponse update(Integer id, ApartmentRequest request) {
        Apartment apartment = load(id);
        // C2 (UC013): cập nhật căn hộ trên phiên bản cũ bị chặn trước mọi kiểm khác.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(request.version(), apartment.getVersion(), "Apartment");
        String number = requireNumber(request.apartmentNumber());
        requireFloor(request.floor());
        requireArea(request.areaM2());
        if (!number.equalsIgnoreCase(apartment.getApartmentNumber())
                && apartments.existsByApartmentNumberIgnoreCase(number)) {
            throw new DuplicateDataException("Apartment number already exists");
        }
        String oldNumber = apartment.getApartmentNumber();
        Integer oldFloor = apartment.getFloor();
        String oldType = apartment.getType();
        Double oldArea = apartment.getAreaM2();
        apartment.setApartmentNumber(number);
        apartment.setFloor(request.floor());
        apartment.setType(normalizeType(request.type()));
        apartment.setAreaM2(request.areaM2());
        Apartment saved = apartments.save(apartment);
        record("Apartment", saved.getId(), "UPDATE",
                "apartmentNumber: " + oldNumber + " -> " + saved.getApartmentNumber()
                        + "; floor: " + oldFloor + " -> " + saved.getFloor()
                        + "; type: " + oldType + " -> " + saved.getType()
                        + "; areaM2: " + oldArea + " -> " + saved.getAreaM2());
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public ApartmentResponse getById(Integer id) {
        return toResponse(load(id));
    }

    @Transactional(readOnly = true)
    public Page<ApartmentResponse> list(int page, int size, Integer floor, String type, Boolean occupied) {
        return list(page, size, null, null, floor, type, null, null, null, occupied);
    }

    /**
     * UC010: lọc theo số căn (chứa, không phân biệt hoa/thường), mã căn hộ (khớp chính xác toàn bộ),
     * tầng (≥1), loại, khoảng diện tích nửa mở [từ, đến) trong (0, 1000], chủ sở hữu đang hiệu lực
     * (không dấu) và trạng thái trống/đang ở; sắp tầng tăng dần rồi số căn; trang 5/10/20.
     */
    @Transactional(readOnly = true)
    public Page<ApartmentResponse> list(int page, int size, String apartmentNumber, String code,
                                        Integer floor, String type, Double areaFrom, Double areaTo,
                                        String ownerName, Boolean occupied) {
        return list(page, size, apartmentNumber, code, floor, type, areaFrom, areaTo, ownerName, occupied, null);
    }

    /** UC010 + sắp xếp theo cột (DC-35): sort dạng "field,asc|desc" với field thuộc danh sách cho phép. */
    public Page<ApartmentResponse> list(int page, int size, String apartmentNumber, String code,
                                        Integer floor, String type, Double areaFrom, Double areaTo,
                                        String ownerName, Boolean occupied, String sort) {
        if (size != 5 && size != 10 && size != 20) {
            throw new InvalidRequestException("Page size must be one of 5, 10, 20");
        }
        if (floor != null && floor < 1) {
            throw new InvalidRequestException("Floor filter must be at least 1");
        }
        if (areaFrom != null && (areaFrom <= 0 || areaFrom > MAX_AREA_M2)) {
            throw new InvalidRequestException("Area from must be greater than 0 and not exceed 1000 m2");
        }
        if (areaTo != null && (areaTo <= 0 || areaTo > MAX_AREA_M2)) {
            throw new InvalidRequestException("Area to must be greater than 0 and not exceed 1000 m2");
        }
        if (areaFrom != null && areaTo != null && areaFrom.compareTo(areaTo) >= 0) {
            throw new InvalidRequestException("Area from must be less than area to");
        }
        String typeFilter = TextSearch.trimToNull(type);
        String numberFilter = TextSearch.trimToNull(apartmentNumber);
        String codeFilter = TextSearch.trimToNull(code);
        List<ApartmentResponse> filtered = apartments.findAll().stream()
                .filter(a -> numberFilter == null || (a.getApartmentNumber() != null
                        && a.getApartmentNumber().toLowerCase(Locale.ROOT)
                                .contains(numberFilter.toLowerCase(Locale.ROOT))))
                .filter(a -> codeFilter == null
                        || codeFilter.equalsIgnoreCase(a.getCode() == null ? "" : a.getCode().trim()))
                .filter(a -> floor == null || floor.equals(a.getFloor()))
                .filter(a -> typeFilter == null
                        || (a.getType() != null && a.getType().equalsIgnoreCase(typeFilter)))
                .filter(a -> areaFrom == null || (a.getAreaM2() != null && a.getAreaM2() >= areaFrom))
                .filter(a -> areaTo == null || (a.getAreaM2() != null && a.getAreaM2() < areaTo))
                .filter(a -> ownerName == null || ownerName.isBlank()
                        || ownerships.findAllByApartmentIdAndEndDateIsNull(a.getId()).stream()
                                .anyMatch(o -> TextSearch.containsNormalized(o.getName(), ownerName)))
                .sorted(Comparator.comparing(Apartment::getFloor, Comparator.nullsLast(Integer::compareTo))
                        .thenComparing(Apartment::getApartmentNumber, String.CASE_INSENSITIVE_ORDER))
                .map(this::toResponse)
                .filter(r -> occupied == null || r.occupied() == occupied)
                .collect(java.util.stream.Collectors.toList());
        applyApartmentSort(filtered, sort);
        int from = Math.min(page * size, filtered.size());
        int to = Math.min(from + size, filtered.size());
        return new PageImpl<>(filtered.subList(from, to), PageRequest.of(page, size), filtered.size());
    }

    private static void applyApartmentSort(List<ApartmentResponse> rows, String sort) {
        if (sort == null || sort.isBlank()) return;
        String[] parts = sort.split(",", 2);
        String field = parts[0].trim();
        boolean desc = parts.length > 1 && parts[1].trim().equalsIgnoreCase("desc");
        Comparator<ApartmentResponse> cmp = switch (field) {
            case "apartmentNumber" -> Comparator.comparing(ApartmentResponse::apartmentNumber,
                    Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER));
            case "code" -> Comparator.comparing(ApartmentResponse::code,
                    Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER));
            case "floor" -> Comparator.comparing(ApartmentResponse::floor,
                    Comparator.nullsLast(Integer::compareTo));
            case "areaM2" -> Comparator.comparing(ApartmentResponse::areaM2,
                    Comparator.nullsLast(Double::compareTo));
            case "type" -> Comparator.comparing(ApartmentResponse::type,
                    Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER));
            default -> null;
        };
        if (cmp != null) rows.sort(desc ? cmp.reversed() : cmp);
    }

    /** UC011: chi tiết căn hộ — chủ đang hiệu lực, khối hộ đang sinh sống và lịch sử sở hữu phân trang 5/10/20. */
    @Transactional(readOnly = true)
    public ApartmentDetailResponse getDetail(Integer id, int page, int size) {
        if (size != 5 && size != 10 && size != 20) {
            throw new InvalidRequestException("Page size must be one of 5, 10, 20");
        }
        Apartment apartment = load(id);
        List<OwnershipResponse> active = ownerships.findAllByApartmentIdAndEndDateIsNull(id).stream()
                .map(this::toOwnershipResponse).toList();
        List<Ownership> all = ownerships.findAllByApartmentIdOrderByStartDateDesc(id);
        List<OwnershipResponse> history = all.stream().map(o -> toOwnershipResponse(o, all)).toList();
        int from = Math.min(page * size, history.size());
        int to = Math.min(from + size, history.size());
        Page<OwnershipResponse> historyPage = new PageImpl<>(history.subList(from, to),
                PageRequest.of(page, size), history.size());
        Household current = households.findAllByApartmentId(id).stream()
                .filter(h -> h.getStatus() == HouseholdStatus.ACTIVE).findFirst().orElse(null);
        return new ApartmentDetailResponse(apartment.getId(), apartment.getCode(),
                apartment.getApartmentNumber(), apartment.getFloor(), apartment.getType(),
                apartment.getAreaM2(), current != null, active, historyPage, apartment.getCreatedAt(),
                current == null ? null : current.getId(),
                current == null ? null : current.getOwnerName(),
                current == null ? null : current.getPhoneNumber(),
                current == null ? null : current.getContactEmail());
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
                .reason(request.reason() == null || request.reason().isBlank() ? null : request.reason().trim())
                .createdBy(CurrentUser.currentUsername())
                .build());
        record("Ownership", saved.getId(), "CREATE",
                "name: -> " + name + "; ownerType: -> " + request.ownerType()
                        + "; startDate: -> " + start);
        return toOwnershipResponse(saved);
    }

    /** Sửa thông tin chủ đang hiệu lực (UC013 4d): không sinh thời kỳ mới, không đổi ngày hiệu lực. */
    public OwnershipResponse updateOwnership(Integer apartmentId, Integer ownershipId, OwnershipRequest request) {
        Ownership ownership = loadOwnership(apartmentId, ownershipId);
        // C2 (UC013): sửa chủ sở hữu trên phiên bản cũ bị chặn.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(request.version(), ownership.getVersion(), "Ownership");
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
        String oldName = ownership.getName();
        String oldPhone = ownership.getPhoneNumber();
        String oldEmail = ownership.getEmail();
        ownership.setName(name);
        ownership.setPhoneNumber(normalizePhone(request.ownerType(), request.phoneNumber()));
        ownership.setEmail(ContactValidator.normalizeEmail(request.email()));
        Ownership saved = ownerships.save(ownership);
        record("Ownership", saved.getId(), "UPDATE",
                "name: " + oldName + " -> " + saved.getName()
                        + "; phoneNumber: " + oldPhone + " -> " + saved.getPhoneNumber()
                        + "; email: " + oldEmail + " -> " + saved.getEmail());
        return toOwnershipResponse(saved);
    }

    /** Kết thúc một đồng sở hữu (UC013 4e): chỉ khi căn hộ còn chủ đang hiệu lực khác. */
    public OwnershipResponse endOwnership(Integer apartmentId, Integer ownershipId, EndOwnershipRequest request) {
        Ownership ownership = loadOwnership(apartmentId, ownershipId);
        // C2 (UC013): kết thúc chủ sở hữu trên phiên bản cũ bị chặn.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(request.version(), ownership.getVersion(), "Ownership");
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
        ownership.setEndReason(request.reason() == null || request.reason().isBlank() ? null : request.reason().trim());
        Ownership saved = ownerships.save(ownership);
        record("Ownership", saved.getId(), "END",
                "endDate: -> " + end + "; reason: " + saved.getEndReason());
        return toOwnershipResponse(saved);
    }

    /** Thay thế chủ sở hữu (UC013 4c): đóng thời kỳ cũ trước ngày hiệu lực của chủ mới trong cùng thao tác. */
    public OwnershipResponse replaceOwnership(Integer apartmentId, Integer ownershipId, ReplaceOwnershipRequest request) {
        Apartment apartment = load(apartmentId);
        Ownership old = loadOwnership(apartmentId, ownershipId);
        // C2 (UC013): thay thế chủ sở hữu trên phiên bản cũ bị chặn.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(request.version(), old.getVersion(), "Ownership");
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
        old.setEndReason(request.reason() == null || request.reason().isBlank() ? null : request.reason().trim());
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
        record("Ownership", saved.getId(), "REPLACE",
                "replacesOwnershipId: -> " + old.getId() + "; name: -> " + name
                        + "; startDate: -> " + start + "; oldEndDate: -> " + old.getEndDate());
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
        List<Ownership> all = ownerships.findAllByApartmentIdOrderByStartDateDesc(apartment.getId());
        List<OwnershipResponse> active = ownerships.findAllByApartmentIdAndEndDateIsNull(apartment.getId())
                .stream().map(o -> toOwnershipResponse(o, all)).toList();
        List<OwnershipResponse> history = all.stream().map(o -> toOwnershipResponse(o, all)).toList();
        Household current = households.findAllByApartmentId(apartment.getId()).stream()
                .filter(h -> h.getStatus() == HouseholdStatus.ACTIVE).findFirst().orElse(null);
        return new ApartmentResponse(apartment.getId(), apartment.getCode(), apartment.getApartmentNumber(),
                apartment.getFloor(), apartment.getType(), apartment.getAreaM2(), current != null, active, history,
                apartment.getCreatedAt(),
                current == null ? null : current.getId(),
                current == null ? null : current.getOwnerName(),
                current == null ? null : current.getPhoneNumber(),
                current == null ? null : current.getContactEmail(),
                apartment.getVersion());
    }

    private OwnershipResponse toOwnershipResponse(Ownership o) {
        return toOwnershipResponse(o, List.of(o));
    }

    /** UC011: "hết hiệu lực từ ngày" = ngày hiệu lực của chủ mới thay thế (thường là endDate + 1). */
    private OwnershipResponse toOwnershipResponse(Ownership o, List<Ownership> siblings) {
        LocalDate effectiveEnd = null;
        if (o.getEndDate() != null) {
            boolean successorStartsOnEndDate = siblings.stream()
                    .anyMatch(other -> !other.getId().equals(o.getId())
                            && o.getEndDate().equals(other.getStartDate()));
            effectiveEnd = successorStartsOnEndDate ? o.getEndDate() : o.getEndDate().plusDays(1);
        }
        return new OwnershipResponse(o.getId(), o.getApartment().getId(), o.getOwnerType(), o.getName(),
                o.getPhoneNumber(), o.getEmail(), o.getStartDate(), o.getEndDate(), o.getEndReason(),
                o.getCreatedBy(), o.getCreatedAt(), effectiveEnd, o.getVersion(), o.getReason());
    }
}
