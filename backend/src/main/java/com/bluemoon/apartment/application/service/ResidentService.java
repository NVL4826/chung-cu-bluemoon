package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ResidentRequest;
import com.bluemoon.apartment.api.response.PopulationChangeResponse;
import com.bluemoon.apartment.api.response.ResidentDetailResponse;
import com.bluemoon.apartment.api.response.ResidentResponse;
import com.bluemoon.apartment.common.validation.TextSearch;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.validation.ContactValidator;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import com.bluemoon.apartment.domain.vocabulary.ResidencyStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

@Service
@Transactional
public class ResidentService {
    private final ResidentRepository residents;
    private final HouseholdRepository households;
    private final PopulationChangeRepository populationChanges;
    private final HistoryRecordService history;

    public ResidentService(ResidentRepository residents, HouseholdRepository households,
                           PopulationChangeRepository populationChanges, HistoryRecordService history) {
        this.residents = residents;
        this.households = households;
        this.populationChanges = populationChanges;
        this.history = history;
    }

    public ResidentResponse create(ResidentRequest request) {
        Household household = households.findById(request.householdId())
                .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + request.householdId()));

        rejectDuplicateIdCard(request.idCardNumber(), null);

        if (Boolean.TRUE.equals(request.isOwner())) {
            requireNoOtherOwner(household.getId(), null);
            requireOwnerRelationship(request.relationshipWithOwner());
        }

        Resident saved = residents.save(Resident.builder()
                .household(household)
                .phoneNumber(ContactValidator.normalizeIndividualPhone(request.phoneNumber()))
                .email(ContactValidator.normalizeEmail(request.email()))
                .fullName(request.fullName())
                .dateOfBirth(request.dateOfBirth())
                .gender(request.gender())
                .idCardNumber(request.idCardNumber())
                .relationshipWithOwner(request.relationshipWithOwner())
                .isOwner(request.isOwner())
                .createdBy(CurrentUser.currentUsername())
                .build());
        history.recordAction("Resident", saved.getId(), "CREATE");
        return ResponseMappers.toResidentResponse(saved);
    }

    @Transactional(readOnly = true)
    public ResidentResponse getById(Integer id) {
        Resident resident = residents.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Resident not found with id: " + id));
        return enrich(resident, changesOf(id));
    }

    @Transactional(readOnly = true)
    public Page<ResidentResponse> listAll(Pageable pageable) {
        return residents.findAll(pageable).map(r -> enrich(r, changesOf(r.getId())));
    }

    /**
     * UC001: tra cứu cư dân theo số căn hộ, họ tên (không dấu), SĐT (chỉ chữ số, tối thiểu 3) và
     * nhóm/trạng thái cư trú. Mặc định chỉ cư dân đang cư trú; sắp theo số căn rồi họ tên; trang 5/10/20.
     */
    @Transactional(readOnly = true)
    public Page<ResidentResponse> searchResidents(String apartmentNumber, String name, String phone,
                                                  String scope, ResidencyStatus residencyStatus,
                                                  Pageable pageable) {
        return searchInternal(apartmentNumber, name, phone, scope, residencyStatus, null, pageable);
    }

    /**
     * UC001: lọc theo một trạng thái cư trú duy nhất ở dạng thô — gồm cả Đã mất (DECEASED)
     * và Đã chuyển đi (MOVED_OUT) tách riêng, vốn không phải giá trị của enum ResidencyStatus.
     * Đã mất = biến động gần nhất có hiệu lực là DEATH; Đã chuyển đi = đã kết thúc cư trú không phải do mất.
     */
    @Transactional(readOnly = true)
    public Page<ResidentResponse> searchResidentsRaw(String apartmentNumber, String name, String phone,
                                                     String scope, String residencyStatusRaw,
                                                     Pageable pageable) {
        ResidencyStatus status = null;
        String endedKind = null;
        if (residencyStatusRaw != null && !residencyStatusRaw.isBlank()) {
            String raw = residencyStatusRaw.trim().toUpperCase(java.util.Locale.ROOT);
            if (raw.equals("DECEASED") || raw.equals("MOVED_OUT")) {
                endedKind = raw;
            } else {
                try {
                    status = ResidencyStatus.valueOf(raw);
                } catch (IllegalArgumentException ex) {
                    throw new InvalidRequestException("Residency status must be PERMANENT, TEMPORARY_RESIDENCE, TEMPORARY_ABSENCE, ENDED, DECEASED or MOVED_OUT");
                }
            }
        }
        return searchInternal(apartmentNumber, name, phone, scope, status, endedKind, pageable);
    }

    private Page<ResidentResponse> searchInternal(String apartmentNumber, String name, String phone,
                                                  String scope, ResidencyStatus residencyStatus,
                                                  String endedKind, Pageable pageable) {
        requirePageSize(pageable);
        String phoneFilter = TextSearch.trimToNull(phone);
        if (phoneFilter != null && (!phoneFilter.chars().allMatch(Character::isDigit) || phoneFilter.length() < 3)) {
            throw new InvalidRequestException("Phone filter must contain digits only and at least 3 digits");
        }
        String group = scope == null || scope.isBlank() ? "RESIDING" : scope.trim().toUpperCase(java.util.Locale.ROOT);
        if (!java.util.List.of("RESIDING", "ENDED", "ALL").contains(group)) {
            throw new InvalidRequestException("Residency scope must be RESIDING, ENDED or ALL");
        }
        String apartmentFilter = TextSearch.trimToNull(apartmentNumber);
        java.time.LocalDate today = java.time.LocalDate.now();
        List<ResidentResponse> filtered = residents.findAll().stream()
                .map(r -> {
                    var changes = changesOf(r.getId());
                    var enriched = enrich(r, changes);
                    return new Object[]{enriched, latestEffectiveChangeType(changes, today)};
                })
                .filter(pair -> {
                    ResidentResponse r = (ResidentResponse) pair[0];
                    Object latestType = pair[1];
                    if (endedKind != null) {
                        if (r.residencyStatus().isResiding()) return false;
                        boolean deceased = latestType == com.bluemoon.apartment.domain.vocabulary.ChangeType.DEATH;
                        return endedKind.equals("DECEASED") == deceased;
                    }
                    return residencyStatus != null ? r.residencyStatus() == residencyStatus
                        : group.equals("ALL") || (group.equals("RESIDING") == r.residencyStatus().isResiding());
                })
                .map(pair -> (ResidentResponse) pair[0])
                .filter(r -> apartmentFilter == null
                        || apartmentFilter.equalsIgnoreCase(r.apartmentNumber() == null ? "" : r.apartmentNumber().trim()))
                .filter(r -> TextSearch.containsNormalized(r.fullName(), name))
                .filter(r -> phoneFilter == null
                        || (r.phoneNumber() != null && r.phoneNumber().contains(phoneFilter)))
                .collect(java.util.stream.Collectors.toList());
        applyResidentSort(filtered, pageable);
        return paginate(filtered, pageable);
    }

    private static Object latestEffectiveChangeType(List<PopulationChange> changes, java.time.LocalDate today) {
        return changes.stream()
                .filter(c -> c.getChangeType() != null && c.getChangeType() != com.bluemoon.apartment.domain.vocabulary.ChangeType.CHANGE_INFO)
                .filter(c -> c.getStartDate() != null && !c.getStartDate().isAfter(today))
                .max(Comparator.comparing(PopulationChange::getStartDate)
                        .thenComparing(c -> c.getCreatedAt() == null ? java.time.LocalDateTime.MIN : c.getCreatedAt()))
                .map(PopulationChange::getChangeType)
                .orElse(null);
    }

    /** DC-35: sắp xếp theo cột khi người dùng bấm tiêu đề cột (field thuộc danh sách cho phép). */
    private static void applyResidentSort(List<ResidentResponse> rows, Pageable pageable) {
        var sort = pageable.getSort();
        Comparator<ResidentResponse> cmp = null;
        if (!sort.isUnsorted()) {
            for (var order : sort) {
                Comparator<ResidentResponse> c = switch (order.getProperty()) {
                    case "fullName" -> Comparator.comparing(ResidentResponse::fullName,
                            Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER));
                    case "apartmentNumber" -> Comparator.comparing(ResidentResponse::apartmentNumber,
                            Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER));
                    case "dateOfBirth" -> Comparator.comparing(ResidentResponse::dateOfBirth,
                            Comparator.nullsLast(java.time.LocalDate::compareTo));
                    case "phoneNumber" -> Comparator.comparing(ResidentResponse::phoneNumber,
                            Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER));
                    default -> null;
                };
                if (c != null) cmp = cmp == null ? (order.isDescending() ? c.reversed() : c)
                        : cmp.thenComparing(order.isDescending() ? c.reversed() : c);
            }
        }
        if (cmp != null) {
            rows.sort(cmp);
        } else {
            rows.sort(Comparator.comparing(ResidentResponse::apartmentNumber,
                            Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER))
                    .thenComparing(ResidentResponse::fullName, String.CASE_INSENSITIVE_ORDER));
        }
    }

    /**
     * UC002: chi tiết cư dân — hộ cư trú (hiện tại/gần nhất) kèm trạng thái hộ và chủ hộ
     * đang hiệu lực/cuối cùng; toàn bộ lịch sử biến động sắp ngày hiệu lực giảm dần, phân trang 5/10/20.
     */
    @Transactional(readOnly = true)
    public ResidentDetailResponse getDetail(Integer id, Pageable pageable) {
        requirePageSize(pageable);
        Resident resident = residents.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Resident not found with id: " + id));
        List<PopulationChange> changes = changesOf(id);
        ResidentResponse enriched = enrich(resident, changes);
        boolean residing = enriched.residencyStatus().isResiding();
        Household household = residing ? resident.getHousehold() : latestHousehold(changes)
                .orElse(resident.getHousehold());
        String headName = headNameOf(household);
        List<PopulationChangeResponse> history = changes.stream()
                .filter(c -> c.getChangeType() != null && c.getChangeType() != ChangeType.CHANGE_INFO)
                .sorted(Comparator.comparing(PopulationChange::getStartDate,
                                Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(c -> c.getCreatedAt() == null ? java.time.LocalDateTime.MIN : c.getCreatedAt(),
                                Comparator.reverseOrder()))
                .map(this::toChangeResponse)
                .toList();
        return new ResidentDetailResponse(enriched, household == null ? null : household.getId(),
                household == null ? null : household.getHouseholdCode(),
                household == null ? null : household.getApartmentNumber(),
                household == null ? null : household.getStatus(),
                residing, headName, enriched.householdRole(), paginate(history, pageable));
    }

    private PopulationChangeResponse toChangeResponse(PopulationChange change) {
        boolean temporary = change.getChangeType() == ChangeType.TEMPORARY_RESIDENCE
                || change.getChangeType() == ChangeType.TEMPORARY_ABSENCE;
        return new PopulationChangeResponse(change.getId(), change.getResident().getId(),
                change.getResident().getFullName(), change.getHousehold().getId(),
                change.getHousehold().getHouseholdCode(), change.getChangeType(), change.getStartDate(),
                change.getEndDate(), change.getReason(), change.getDestinationAddress(), change.getSourceAddress(),
                change.getIsApproved(), change.getCreatedAt(),
                change.getHousehold() == null ? null : change.getHousehold().getApartmentNumber(),
                change.getCreatedBy(),
                temporary && change.getEndDate() != null ? change.getEndDate().plusDays(1) : null);
    }

    private List<PopulationChange> changesOf(Integer residentId) {
        List<PopulationChange> changes = populationChanges
                .findAllByResidentIdOrderByStartDateAscCreatedAtAsc(residentId);
        return changes == null ? List.of() : changes;
    }

    /** Làm giàu ResidentResponse bằng trạng thái cư trú/số căn/vai trò theo UC001-UC002. */
    private ResidentResponse enrich(Resident resident, List<PopulationChange> changes) {
        ResidencyStatus status = ResidencyService.derive(changes, LocalDate.now());
        boolean residing = status.isResiding();
        LocalDate expectedEnd = null;
        if (status == ResidencyStatus.TEMPORARY_RESIDENCE || status == ResidencyStatus.TEMPORARY_ABSENCE) {
            expectedEnd = changes.stream()
                    .filter(c -> c.getChangeType() != null && c.getChangeType() != ChangeType.CHANGE_INFO)
                    .filter(c -> c.getStartDate() != null && !c.getStartDate().isAfter(LocalDate.now()))
                    .max(Comparator.comparing(PopulationChange::getStartDate)
                            .thenComparing(c -> c.getCreatedAt() == null
                                    ? java.time.LocalDateTime.MIN : c.getCreatedAt()))
                    .map(c -> c.getEndDate() == null ? null : c.getEndDate().plusDays(1))
                    .orElse(null);
        }
        Household displayHousehold = residing ? resident.getHousehold() : latestHousehold(changes)
                .orElse(resident.getHousehold());
        String apartment = displayHousehold == null ? null : displayHousehold.getApartmentNumber();
        String role = residing ? (Boolean.TRUE.equals(resident.getIsOwner()) ? "Chủ hộ" : "Thành viên") : null;
        return new ResidentResponse(resident.getId(),
                resident.getHousehold() == null ? null : resident.getHousehold().getId(),
                resident.getHousehold() == null ? null : resident.getHousehold().getHouseholdCode(),
                resident.getFullName(), resident.getDateOfBirth(), resident.getGender(),
                resident.getIdCardNumber(), resident.getRelationshipWithOwner(), resident.getIsOwner(),
                resident.getPhoneNumber(), resident.getEmail(), resident.getCreatedAt(),
                status, expectedEnd, apartment, role, resident.getVersion());
    }

    private Optional<Household> latestHousehold(List<PopulationChange> changes) {
        return changes.stream()
                .filter(c -> c.getHousehold() != null)
                .max(Comparator.<PopulationChange, LocalDate>comparing(c -> c.getStartDate() == null ? LocalDate.MIN : c.getStartDate())
                        .thenComparing(c -> c.getCreatedAt() == null
                                ? java.time.LocalDateTime.MIN : c.getCreatedAt()))
                .map(PopulationChange::getHousehold);
    }

    private String headNameOf(Household household) {
        if (household == null) {
            return null;
        }
        return residents.findAllByHouseholdId(household.getId()).stream()
                .filter(r -> Boolean.TRUE.equals(r.getIsOwner()))
                .map(Resident::getFullName).findFirst()
                .orElse(household.getOwnerName());
    }

    private static void requirePageSize(Pageable pageable) {
        int size = pageable.getPageSize();
        if (size != 5 && size != 10 && size != 20) {
            throw new InvalidRequestException("Page size must be one of 5, 10, 20");
        }
    }

    private static <T> Page<T> paginate(List<T> all, Pageable pageable) {
        int from = Math.min((int) pageable.getOffset(), all.size());
        int to = Math.min(from + pageable.getPageSize(), all.size());
        return new PageImpl<>(all.subList(from, to),
                PageRequest.of(pageable.getPageNumber(), pageable.getPageSize()), all.size());
    }

    @Transactional(readOnly = true)
    public List<ResidentResponse> listByHousehold(Integer householdId) {
        if (!households.existsById(householdId)) {
            throw new EntityNotFoundException("Household not found with id: " + householdId);
        }
        return residents.findAllByHouseholdId(householdId).stream()
                .map(r -> enrich(r, changesOf(r.getId())))
                .toList();
    }

    public ResidentResponse update(Integer id, ResidentRequest request) {
        Resident resident = residents.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Resident not found with id: " + id));
        // C2 (UC003 luồng 7b): phiên bản không khớp nghĩa là hồ sơ đã bị sửa bởi người khác.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(request.version(), resident.getVersion(), "Resident");

        Household household = resident.getHousehold();
        if (!request.householdId().equals(household.getId())) {
            throw new InvalidRequestException(
                    "Resident cannot be moved to another household here; use population change (UC009)");
        }
        if (request.idCardNumber() != null && !request.idCardNumber().equals(resident.getIdCardNumber())) {
            throw new InvalidRequestException(
                    "ID card number cannot be changed; it is the resident's immutable identifier");
        }
        if (!java.util.Objects.equals(request.relationshipWithOwner(), resident.getRelationshipWithOwner())
                || !java.util.Objects.equals(request.isOwner(), resident.getIsOwner())) {
            throw new InvalidRequestException(
                    "Relationship and household-owner status cannot be changed here; use UC008");
        }

        String fullName = request.fullName().trim();
        if (fullName.isEmpty()) {
            throw new InvalidRequestException("Full name cannot be empty");
        }
        LocalDate dateOfBirth = request.dateOfBirth();
        if (dateOfBirth == null || dateOfBirth.getYear() < 1900
                || dateOfBirth.isAfter(LocalDate.now())) {
            throw new InvalidRequestException("Date of birth must be between 1900 and the current year");
        }
        String phoneNumber = unchanged(request.phoneNumber(), resident.getPhoneNumber())
                ? resident.getPhoneNumber()
                : ContactValidator.normalizeIndividualPhone(request.phoneNumber());
        String email = unchanged(request.email(), resident.getEmail())
                ? resident.getEmail()
                : ContactValidator.normalizeEmail(request.email());

        java.util.Map<String, String[]> changes = new java.util.LinkedHashMap<>();
        addChange(changes, "fullName", resident.getFullName(), fullName);
        addChange(changes, "dateOfBirth", resident.getDateOfBirth(), dateOfBirth);
        addChange(changes, "gender", resident.getGender(), request.gender());
        addChange(changes, "phoneNumber", resident.getPhoneNumber(), phoneNumber);
        addChange(changes, "email", resident.getEmail(), email);
        if (changes.isEmpty()) {
            throw new InvalidRequestException("No changes to save");
        }

        resident.setPhoneNumber(phoneNumber);
        resident.setEmail(email);
        resident.setFullName(fullName);
        resident.setDateOfBirth(dateOfBirth);
        resident.setGender(request.gender());
        Resident saved = residents.save(resident);

        history.recordAction("Resident", saved.getId(), "UPDATE", describe(changes));
        return ResponseMappers.toResidentResponse(saved);
    }

    /** So sánh sau cắt khoảng trắng: trường không đổi thì không kiểm định dạng lại (SRS UC003 bước 6). */
    private static boolean unchanged(String incoming, String current) {
        String left = incoming == null ? null : incoming.trim();
        String right = current == null ? null : current.trim();
        return java.util.Objects.equals(left, right);
    }

    private static void addChange(java.util.Map<String, String[]> changes, String field,
                                  Object oldValue, Object newValue) {
        String before = oldValue == null ? null : oldValue.toString();
        String after = newValue == null ? null : newValue.toString();
        if (!java.util.Objects.equals(before, after)) {
            changes.put(field, new String[]{before, after});
        }
    }

    private static String describe(java.util.Map<String, String[]> changes) {
        return changes.entrySet().stream()
                .map(e -> e.getKey() + ": " + e.getValue()[0] + " -> " + e.getValue()[1])
                .collect(java.util.stream.Collectors.joining("; "));
    }

    public void delete(Integer id) {
        Resident resident = residents.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Resident not found with id: " + id));

        if (Boolean.TRUE.equals(resident.getIsOwner())) {
            throw new InvalidRequestException("Cannot delete a resident who is the owner of a household");
        }
        if (!populationChanges.findAllByResidentId(id).isEmpty()) {
            throw new InvalidRequestException(
                    "Cannot delete a resident with population changes. Delete the changes first.");
        }
        residents.deleteById(id);
        history.recordAction("Resident", id, "DELETE");
    }

    @Transactional(readOnly = true)
    public List<ResidentResponse> search(String keyword) {
        if (keyword == null || keyword.isBlank()) {
            return List.of();
        }
        return residents.findAll().stream()
                .filter(r -> TextSearch.containsNormalized(r.getFullName(), keyword)
                        || (r.getIdCardNumber() != null && r.getIdCardNumber().contains(keyword)))
                .map(r -> enrich(r, changesOf(r.getId())))
                .toList();
    }

    private void rejectDuplicateIdCard(String idCardNumber, Integer selfId) {
        if (idCardNumber == null || idCardNumber.isBlank()) {
            return;
        }
        residents.findByIdCardNumber(idCardNumber).ifPresent(existing -> {
            if (selfId == null || !existing.getId().equals(selfId)) {
                throw new InvalidRequestException("Resident with this ID card number already exists");
            }
        });
    }

    private void requireNoOtherOwner(Integer householdId, Integer selfId) {
        boolean ownerExists = residents.findAllByHouseholdId(householdId).stream()
                .filter(r -> selfId == null || !r.getId().equals(selfId))
                .anyMatch(r -> Boolean.TRUE.equals(r.getIsOwner()));
        if (ownerExists) {
            throw new InvalidRequestException("This household already has an owner");
        }
    }

    private void requireOwnerRelationship(RelationshipType relationship) {
        if (relationship != RelationshipType.OWNER) {
            throw new InvalidRequestException("Owner must have relationship type OWNER");
        }
    }
}
