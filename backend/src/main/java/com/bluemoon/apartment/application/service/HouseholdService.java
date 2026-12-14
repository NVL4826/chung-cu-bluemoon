package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ChangeHeadRequest;
import com.bluemoon.apartment.api.request.EndHouseholdRequest;
import com.bluemoon.apartment.api.request.HouseholdRequest;
import com.bluemoon.apartment.api.request.UpdateHouseholdContactRequest;
import com.bluemoon.apartment.api.response.HouseholdDetailResponse;
import com.bluemoon.apartment.api.response.HouseholdResponse;
import com.bluemoon.apartment.api.response.PopulationChangeResponse;
import com.bluemoon.apartment.api.response.ResidentResponse;
import com.bluemoon.apartment.common.validation.TextSearch;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.validation.ContactValidator;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.ApartmentRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.Gender;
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
import java.time.LocalDateTime;
import java.time.Period;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@Transactional
public class HouseholdService {
    private final HouseholdRepository households;
    private final ResidentRepository residents;
    private final DonationRepository donations;
    private final FeeCollectionRepository feeCollections;
    private final PopulationChangeRepository populationChanges;
    private final ApartmentRepository apartments;
    private final HistoryRecordService history;

    public HouseholdService(HouseholdRepository households, ResidentRepository residents,
                            DonationRepository donations, FeeCollectionRepository feeCollections,
                            PopulationChangeRepository populationChanges, ApartmentRepository apartments,
                            HistoryRecordService history) {
        this.households = households;
        this.residents = residents;
        this.donations = donations;
        this.feeCollections = feeCollections;
        this.populationChanges = populationChanges;
        this.apartments = apartments;
        this.history = history;
    }

    /**
     * UC007: đường chuẩn chọn căn hộ trống từ danh mục, tạo/chọn chủ hộ ban đầu và ghi biến động
     * chuyển đến trong cùng giao dịch. Đường cũ (chỉ có số căn dạng text) giữ để tương thích dữ
     * liệu trước khi có danh mục căn hộ.
     */
    public HouseholdResponse create(HouseholdRequest request) {
        if (request.apartmentId() != null) {
            return createInApartment(request);
        }
        return createLegacy(request);
    }

    private HouseholdResponse createLegacy(HouseholdRequest request) {
        requireText(request.apartmentNumber(), "Apartment number cannot be empty");
        if (request.areaM2() == null || request.areaM2() <= 0) {
            throw new InvalidRequestException("Area must be positive");
        }
        requireText(request.address(), "Address cannot be empty");
        requireText(request.ownerName(), "Owner name cannot be empty");
        String phone = ContactValidator.normalizeIndividualPhone(request.phoneNumber());
        if (phone == null) {
            throw new InvalidRequestException("Phone number cannot be empty");
        }
        String code = resolveCode(request.householdCode());

        Household saved = households.save(Household.builder()
                .status(HouseholdStatus.ACTIVE)
                .householdCode(code)
                .apartmentNumber(request.apartmentNumber().trim())
                .areaM2(request.areaM2())
                .address(request.address().trim())
                .ownerName(request.ownerName().trim())
                .phoneNumber(phone)
                .registrationDate(LocalDateTime.now())
                .createdBy(CurrentUser.currentUsername())
                .build());
        history.recordAction("Household", saved.getId(), "CREATE", "householdCode: -> " + code);
        return toResponse(saved);
    }

    private HouseholdResponse createInApartment(HouseholdRequest request) {
        Apartment apartment = apartments.findById(request.apartmentId())
                .orElseThrow(() -> new EntityNotFoundException(
                        "Apartment not found with id: " + request.apartmentId()));
        if (households.existsByApartmentIdAndStatus(apartment.getId(), HouseholdStatus.ACTIVE)) {
            throw new InvalidRequestException("Apartment already has an active household");
        }

        Resident head = request.headResidentId() != null
                ? eligibleExistingHead(request.headResidentId())
                : newHead(request);
        LocalDate moveIn = request.moveInDate() == null ? LocalDate.now() : request.moveInDate();
        if (moveIn.isAfter(LocalDate.now())) {
            throw new InvalidRequestException("Move-in date must not be in the future");
        }
        String reason = requireText(request.moveInReason(), "Move-in reason cannot be empty");
        if (moveIn.getYear() < head.getDateOfBirth().getYear()) {
            throw new InvalidRequestException("Move-in date must not be before the head's birth year");
        }
        Optional<LocalDate> lastEnded = households.findAllByApartmentId(apartment.getId()).stream()
                .filter(h -> h.getStatus() == HouseholdStatus.ENDED && h.getEndedDate() != null)
                .map(Household::getEndedDate)
                .max(LocalDate::compareTo);
        if (lastEnded.isPresent() && moveIn.isBefore(lastEnded.get())) {
            throw new InvalidRequestException(
                    "Move-in date must not be before the previous household's end date");
        }
        latestChange(populationChanges.findAllByResidentIdOrderByStartDateAscCreatedAtAsc(head.getId()),
                moveIn).ifPresent(change -> {
            if (moveIn.isBefore(change.getStartDate())) {
                throw new InvalidRequestException(
                        "Move-in date must not be before the resident's latest population change");
            }
        });

        // C2 (UC007): kiểm lại căn hộ còn trống ngay trước khi lưu, thu hẹp cửa sổ race tạo hộ trùng.
        if (households.existsByApartmentIdAndStatus(apartment.getId(), HouseholdStatus.ACTIVE)) {
            throw new InvalidRequestException("Apartment already has an active household");
        }

        String code = resolveCode(request.householdCode());
        String contactPhone = ContactValidator.normalizeIndividualPhone(
                request.contactPhoneNumber() == null ? request.headPhoneNumber() : request.contactPhoneNumber());
        String contactEmail = ContactValidator.normalizeEmail(request.contactEmail());

        Household saved = households.save(Household.builder()
                .status(HouseholdStatus.ACTIVE)
                .householdCode(code)
                .apartment(apartment)
                .apartmentNumber(apartment.getApartmentNumber())
                .areaM2(apartment.getAreaM2())
                .address(request.address() == null ? "" : request.address().trim())
                .ownerName(head.getFullName())
                .phoneNumber(contactPhone == null ? "" : contactPhone)
                .contactEmail(contactEmail)
                .registrationDate(moveIn.atStartOfDay())
                .createdBy(CurrentUser.currentUsername())
                .build());

        head.setHousehold(saved);
        head.setIsOwner(true);
        head.setRelationshipWithOwner(RelationshipType.OWNER);
        Resident savedHead = residents.save(head);

        populationChanges.save(PopulationChange.builder()
                .resident(savedHead)
                .household(saved)
                .changeType(ChangeType.MOVE_IN)
                .startDate(moveIn)
                .reason(reason)
                .isApproved(true)
                .fromOutsideHousehold(false)
                .createdBy(CurrentUser.currentUsername())
                .build());

        history.recordAction("Household", saved.getId(), "CREATE",
                "apartmentNumber: -> " + apartment.getApartmentNumber()
                        + "; head: -> " + savedHead.getFullName()
                        + "; moveInDate: -> " + moveIn
                        + "; reason: -> " + reason);
        return toResponse(saved);
    }

    private Resident newHead(HouseholdRequest request) {
        String fullName = requireText(request.headFullName(), "Head full name cannot be empty");
        LocalDate dateOfBirth = request.headDateOfBirth();
        if (dateOfBirth == null || dateOfBirth.getYear() < 1900 || dateOfBirth.isAfter(LocalDate.now())) {
            throw new InvalidRequestException("Head date of birth must be between 1900 and the current year");
        }
        Gender gender = request.headGender();
        if (gender == null) {
            throw new InvalidRequestException("Head gender cannot be null");
        }
        if (Period.between(dateOfBirth, LocalDate.now()).getYears() < 18) {
            throw new InvalidRequestException("Head of household must be at least 18 years old");
        }
        return Resident.builder()
                .fullName(fullName)
                .dateOfBirth(dateOfBirth)
                .gender(gender)
                .phoneNumber(ContactValidator.normalizeIndividualPhone(request.headPhoneNumber()))
                .email(ContactValidator.normalizeEmail(request.headEmail()))
                .relationshipWithOwner(RelationshipType.OWNER)
                .isOwner(true)
                .createdBy(CurrentUser.currentUsername())
                .build();
    }

    /** Hồ sơ đã có chỉ dùng lại khi đã chuyển đi và hộ cũ không còn đang sinh sống (BR-NV01-06/08). */
    private Resident eligibleExistingHead(Integer residentId) {
        Resident resident = residents.findById(residentId)
                .orElseThrow(() -> new EntityNotFoundException("Resident not found with id: " + residentId));
        Household previous = resident.getHousehold();
        if (previous != null && previous.getStatus() == HouseholdStatus.ACTIVE) {
            throw new InvalidRequestException("Head resident is still living in another household");
        }
        List<PopulationChange> history = populationChanges
                .findAllByResidentIdOrderByStartDateAscCreatedAtAsc(residentId);
        if (ResidencyService.derive(history, LocalDate.now()) != ResidencyStatus.ENDED) {
            throw new InvalidRequestException("Head resident must have moved out before being reused");
        }
        if (Period.between(resident.getDateOfBirth(), LocalDate.now()).getYears() < 18) {
            throw new InvalidRequestException("Head of household must be at least 18 years old");
        }
        return resident;
    }

    @Transactional(readOnly = true)
    public HouseholdResponse getById(Integer id) {
        return households.findById(id)
                .map(this::toResponse)
                .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + id));
    }

    @Transactional(readOnly = true)
    public HouseholdResponse getByCode(String householdCode) {
        return households.findByHouseholdCode(householdCode)
                .map(this::toResponse)
                .orElseThrow(() -> new EntityNotFoundException("Household not found with code: " + householdCode));
    }

    @Transactional(readOnly = true)
    public Page<HouseholdResponse> listAll(Pageable pageable) {
        return households.findAll(pageable).map(this::toResponse);
    }

    /**
     * UC005: danh sách hộ theo số căn/chủ hộ (không dấu)/trạng thái; mặc định chỉ hộ đang sinh sống;
     * sắp theo số căn, hộ đang sinh sống trước, hộ đã kết thúc theo ngày kết thúc giảm dần; trang 5/10/20.
     */
    @Transactional(readOnly = true)
    public Page<HouseholdResponse> listHouseholds(String apartmentNumber, String headName,
                                                  String status, Pageable pageable) {
        requirePageSize(pageable);
        String effectiveStatus = status == null || status.isBlank() ? "ACTIVE"
                : status.trim().toUpperCase(java.util.Locale.ROOT);
        if (!List.of("ACTIVE", "ENDED", "ALL").contains(effectiveStatus)) {
            throw new InvalidRequestException("Household status filter must be ACTIVE, ENDED or ALL");
        }
        String apartmentFilter = TextSearch.trimToNull(apartmentNumber);
        List<HouseholdResponse> filtered = households.findAll().stream()
                .map(this::toResponse)
                .filter(h -> effectiveStatus.equals("ALL")
                        || (effectiveStatus.equals("ACTIVE")
                                ? h.status() == HouseholdStatus.ACTIVE : h.status() == HouseholdStatus.ENDED))
                .filter(h -> apartmentFilter == null
                        || apartmentFilter.equalsIgnoreCase(h.apartmentNumber() == null ? "" : h.apartmentNumber().trim()))
                .filter(h -> TextSearch.containsNormalized(h.headName(), headName))
                .collect(java.util.stream.Collectors.toList());
        applyHouseholdSort(filtered, pageable);
        int from = Math.min((int) pageable.getOffset(), filtered.size());
        int to = Math.min(from + pageable.getPageSize(), filtered.size());
        return new PageImpl<>(filtered.subList(from, to),
                PageRequest.of(pageable.getPageNumber(), pageable.getPageSize()), filtered.size());
    }

    /** DC-35: sắp xếp theo cột khi người dùng bấm tiêu đề cột (field thuộc danh sách cho phép). */
    private static void applyHouseholdSort(List<HouseholdResponse> rows, Pageable pageable) {
        var sort = pageable.getSort();
        Comparator<HouseholdResponse> cmp = null;
        if (!sort.isUnsorted()) {
            for (var order : sort) {
                Comparator<HouseholdResponse> c = switch (order.getProperty()) {
                    case "apartmentNumber" -> Comparator.comparing(HouseholdResponse::apartmentNumber,
                            Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER));
                    case "headName", "ownerName" -> Comparator.comparing(HouseholdResponse::headName,
                            Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER));
                    case "householdCode" -> Comparator.comparing(HouseholdResponse::householdCode,
                            Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER));
                    case "endedDate" -> Comparator.comparing(HouseholdResponse::endedDate,
                            Comparator.nullsLast(java.time.LocalDate::compareTo));
                    case "status" -> Comparator.comparing(h -> h.status() == HouseholdStatus.ACTIVE ? 0 : 1);
                    default -> null;
                };
                if (c != null) cmp = cmp == null ? (order.isDescending() ? c.reversed() : c)
                        : cmp.thenComparing(order.isDescending() ? c.reversed() : c);
            }
        }
        if (cmp != null) {
            rows.sort(cmp);
        } else {
            rows.sort(Comparator.comparing(HouseholdResponse::apartmentNumber,
                            Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER))
                    .thenComparing(h -> h.status() == HouseholdStatus.ACTIVE ? 0 : 1)
                    .thenComparing(HouseholdResponse::endedDate,
                            Comparator.nullsLast(Comparator.reverseOrder())));
        }
    }

    /**
     * UC006: chi tiết hộ — trạng thái/ngày kết thúc, chủ hộ đang hiệu lực/cuối cùng, liên lạc riêng
     * của hộ và danh sách nhân khẩu phân trang 5/10/20 (chủ hộ đứng đầu, còn lại theo họ tên).
     */
    @Transactional(readOnly = true)
    public HouseholdDetailResponse getDetail(Integer id, Pageable pageable) {
        requirePageSize(pageable);
        Household household = households.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + id));
        boolean ended = household.getStatus() == HouseholdStatus.ENDED;
        List<Resident> everMembers = ended ? everBelonged(household) : residingMembers(household);
        List<HouseholdDetailResponse.HouseholdMemberView> views = everMembers.stream()
                .map(member -> toMemberView(member, household))
                .sorted(Comparator.comparing((HouseholdDetailResponse.HouseholdMemberView v) ->
                                Boolean.TRUE.equals(v.resident().isOwner()) ? 0 : 1)
                        .thenComparing(v -> v.resident().fullName(), String.CASE_INSENSITIVE_ORDER))
                .toList();
        int from = Math.min((int) pageable.getOffset(), views.size());
        int to = Math.min(from + pageable.getPageSize(), views.size());
        Page<HouseholdDetailResponse.HouseholdMemberView> page = new PageImpl<>(views.subList(from, to),
                PageRequest.of(pageable.getPageNumber(), pageable.getPageSize()), views.size());
        return new HouseholdDetailResponse(household.getId(), household.getHouseholdCode(),
                household.getApartmentNumber(), household.getStatus(),
                ended ? household.getEndedDate() : null,
                headNameOf(household, residents.findAllByHouseholdId(id)), !ended,
                household.getPhoneNumber(), household.getContactEmail(), page);
    }

    private List<Resident> residingMembers(Household household) {
        return residents.findAllByHouseholdId(household.getId()).stream()
                .filter(r -> ResidencyService.derive(changesOf(r.getId()), LocalDate.now()).isResiding())
                .toList();
    }

    private List<Resident> everBelonged(Household household) {
        Map<Integer, Resident> byId = new LinkedHashMap<>();
        for (Resident r : residents.findAllByHouseholdId(household.getId())) {
            byId.put(r.getId(), r);
        }
        List<PopulationChange> inHousehold = populationChanges.findAllByHouseholdId(household.getId());
        if (inHousehold != null) {
            for (PopulationChange c : inHousehold) {
                if (c.getResident() != null && c.getResident().getId() != null
                        && !byId.containsKey(c.getResident().getId())) {
                    byId.put(c.getResident().getId(), c.getResident());
                }
            }
        }
        return new java.util.ArrayList<>(byId.values());
    }

    private HouseholdDetailResponse.HouseholdMemberView toMemberView(Resident member, Household household) {
        boolean ended = household.getStatus() == HouseholdStatus.ENDED;
        List<PopulationChange> all = changesOf(member.getId());
        List<PopulationChange> inHousehold = all.stream()
                .filter(c -> c.getHousehold() != null && household.getId().equals(c.getHousehold().getId()))
                .filter(c -> c.getChangeType() != null && c.getChangeType() != ChangeType.CHANGE_INFO)
                .toList();
        PopulationChange latest = inHousehold.stream().max(changeOrder()).orElse(null);
        PopulationChange leave = ended ? inHousehold.stream()
                .filter(c -> c.getChangeType() == ChangeType.MOVE_OUT || c.getChangeType() == ChangeType.DEATH
                        || (c.getChangeType() == ChangeType.END_TEMPORARY_RESIDENCE
                                && Boolean.TRUE.equals(c.getFromOutsideHousehold())))
                .max(changeOrder()).orElse(null) : null;
        ResidencyStatus status = ResidencyService.derive(all, LocalDate.now());
        ResidentResponse enriched = new ResidentResponse(member.getId(),
                member.getHousehold() == null ? null : member.getHousehold().getId(),
                member.getHousehold() == null ? null : member.getHousehold().getHouseholdCode(),
                member.getFullName(), member.getDateOfBirth(), member.getGender(), member.getIdCardNumber(),
                member.getRelationshipWithOwner(), member.getIsOwner(), member.getPhoneNumber(),
                member.getEmail(), member.getCreatedAt(),
                ended ? null : status,
                ended ? null : expectedEndOf(all, status),
                household.getApartmentNumber(),
                ended ? null : (Boolean.TRUE.equals(member.getIsOwner()) ? "Chủ hộ" : "Thành viên"),
                member.getVersion());
        return new HouseholdDetailResponse.HouseholdMemberView(enriched,
                latest == null ? null : ResponseMappers.toPopulationChangeResponse(latest),
                leave == null ? null : ResponseMappers.toPopulationChangeResponse(leave));
    }

    private static Comparator<PopulationChange> changeOrder() {
        return Comparator.comparing((PopulationChange c) -> c.getStartDate() == null ? LocalDate.MIN : c.getStartDate())
                .thenComparing(c -> c.getCreatedAt() == null ? LocalDateTime.MIN : c.getCreatedAt());
    }

    private LocalDate expectedEndOf(List<PopulationChange> changes, ResidencyStatus status) {
        if (status != ResidencyStatus.TEMPORARY_RESIDENCE && status != ResidencyStatus.TEMPORARY_ABSENCE) {
            return null;
        }
        return changes.stream()
                .filter(c -> c.getChangeType() != null && c.getChangeType() != ChangeType.CHANGE_INFO)
                .filter(c -> c.getStartDate() != null && !c.getStartDate().isAfter(LocalDate.now()))
                .max(changeOrder())
                .map(c -> c.getEndDate() == null ? null : c.getEndDate().plusDays(1))
                .orElse(null);
    }

    private List<PopulationChange> changesOf(Integer residentId) {
        List<PopulationChange> changes = populationChanges
                .findAllByResidentIdOrderByStartDateAscCreatedAtAsc(residentId);
        return changes == null ? List.of() : changes;
    }

    private String headNameOf(Household household, List<Resident> members) {
        return members.stream()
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

    /** UC008 luồng chính: chỉ sửa liên lạc riêng của hộ, ghi vết cũ → mới. */
    public HouseholdResponse update(Integer id, UpdateHouseholdContactRequest request) {
        Household household = requireActive(id);
        // C2 (UC008): chống sửa liên lạc hộ đồng thời trên dữ liệu cũ.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(request.version(), household.getVersion(), "Household");
        String phone = request.phoneNumber() == null
                ? household.getPhoneNumber()
                : ContactValidator.normalizeIndividualPhone(request.phoneNumber());
        String email = request.email() == null
                ? household.getContactEmail()
                : ContactValidator.normalizeEmail(request.email());

        Map<String, String[]> changes = new LinkedHashMap<>();
        addChange(changes, "phoneNumber", household.getPhoneNumber(), phone);
        addChange(changes, "email", household.getContactEmail(), email);
        if (changes.isEmpty()) {
            throw new InvalidRequestException("No changes to save");
        }
        household.setPhoneNumber(phone == null ? "" : phone);
        household.setContactEmail(email);
        Household saved = households.save(household);
        history.recordAction("Household", saved.getId(), "UPDATE", describe(changes));
        return toResponse(saved);
    }

    /** Tương thích endpoint cũ: bỏ qua các trường ngoài liên lạc của hộ. */
    public HouseholdResponse update(Integer id, HouseholdRequest request) {
        return update(id, new UpdateHouseholdContactRequest(request.phoneNumber(), request.contactEmail()));
    }

    /** UC008 luồng 4b: đổi chủ hộ ngay tại thời điểm lưu, không sinh biến động nhân khẩu. */
    public HouseholdResponse changeHead(Integer id, ChangeHeadRequest request) {
        Household household = requireActive(id);
        // C2 (UC008): đổi chủ hộ trên phiên bản hộ đã thay đổi phải tải lại.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(request.version(), household.getVersion(), "Household");
        List<Resident> members = residents.findAllByHouseholdId(id);
        Resident next = members.stream()
                .filter(r -> r.getId().equals(request.residentId()))
                .findFirst()
                .orElseThrow(() -> new InvalidRequestException(
                        "New head must be a resident of this household"));
        Resident current = members.stream()
                .filter(r -> Boolean.TRUE.equals(r.getIsOwner()))
                .findFirst()
                .orElse(null);
        if (current != null && current.getId().equals(next.getId())) {
            throw new InvalidRequestException("New head must differ from the current head");
        }
        if (Period.between(next.getDateOfBirth(), LocalDate.now()).getYears() < 18) {
            throw new InvalidRequestException("New head must be at least 18 years old");
        }
        latestChange(populationChanges.findAllByResidentIdOrderByStartDateAscCreatedAtAsc(next.getId()),
                LocalDate.now()).ifPresent(last -> {
            boolean outsideStillOpen = last.getChangeType() == ChangeType.TEMPORARY_RESIDENCE
                    && Boolean.TRUE.equals(last.getFromOutsideHousehold())
                    && (last.getEndDate() == null || last.getEndDate().isAfter(LocalDate.now()));
            if (outsideStillOpen) {
                throw new InvalidRequestException(
                        "A resident on a temporary stay from outside the household cannot become head");
            }
        });

        if (current != null) {
            current.setIsOwner(false);
            residents.save(current);
        }
        next.setIsOwner(true);
        next.setRelationshipWithOwner(RelationshipType.OWNER);
        residents.save(next);
        history.recordAction("Household", id, "CHANGE_HEAD",
                "head: " + (current == null ? "-" : current.getFullName()) + " -> " + next.getFullName());
        return toResponse(household);
    }

    /**
     * Kết thúc hộ (SRS UC008 luồng 4c): hộ chuyển Ended, mọi cư dân còn đang cư trú ghi biến động
     * chuyển đi gắn hộ với cùng ngày hiệu lực/lý do. Người đã mất không bị ghi chuyển đi.
     */
    public HouseholdResponse endHousehold(Integer id, EndHouseholdRequest request) {
        Household household = requireActive(id);
        // C2 (UC008): kết thúc hộ trên phiên bản hộ đã thay đổi phải tải lại.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(request.version(), household.getVersion(), "Household");
        LocalDate endDate = request.endDate() == null ? LocalDate.now() : request.endDate();
        if (endDate.isAfter(LocalDate.now())) {
            throw new InvalidRequestException("End date must not be in the future");
        }
        String reason = requireText(request.reason(), "End reason cannot be empty");
        if (reason.length() > 500) {
            throw new InvalidRequestException("End reason must not exceed 500 characters");
        }

        List<Resident> members = residents.findAllByHouseholdId(id);
        Optional<LocalDate> latestHouseholdChange = populationChanges.findAllByHouseholdId(id).stream()
                .map(PopulationChange::getStartDate)
                .filter(Objects::nonNull)
                .max(LocalDate::compareTo);
        if (latestHouseholdChange.isPresent() && endDate.isBefore(latestHouseholdChange.get())) {
            throw new InvalidRequestException(
                    "End date must not be before the latest population change of the household");
        }
        for (Resident member : members) {
            if (endDate.getYear() < member.getDateOfBirth().getYear()) {
                throw new InvalidRequestException(
                        "End date must not be before a resident's birth year");
            }
        }

        household.setStatus(HouseholdStatus.ENDED);
        household.setEndedDate(endDate);
        household.setEndedReason(reason);
        Household saved = households.save(household);

        int movedOut = 0;
        for (Resident member : members) {
            List<PopulationChange> changes =
                    populationChanges.findAllByResidentIdOrderByStartDateAscCreatedAtAsc(member.getId());
            Optional<PopulationChange> latest = latestChange(changes, endDate);
            if (latest.isPresent() && latest.get().getChangeType() == ChangeType.DEATH) {
                continue;
            }
            if (ResidencyService.derive(changes, endDate).isResiding()) {
                populationChanges.save(PopulationChange.builder()
                        .resident(member)
                        .household(saved)
                        .changeType(ChangeType.MOVE_OUT)
                        .startDate(endDate)
                        .reason(reason)
                        .isApproved(true)
                        .fromOutsideHousehold(false)
                        .createdBy(CurrentUser.currentUsername())
                        .build());
                movedOut++;
            }
        }
        history.recordAction("Household", saved.getId(), "END",
                "endedDate: -> " + endDate + "; reason: -> " + reason + "; movedOut: -> " + movedOut);
        return toResponse(saved);
    }

    public void delete(Integer id) {
        households.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + id));

        if (!residents.findAllByHouseholdId(id).isEmpty()) {
            throw new InvalidRequestException("Cannot delete household with residents");
        }
        households.deleteById(id);
        history.recordAction("Household", id, "DELETE");
    }

    @Transactional(readOnly = true)
    public List<HouseholdResponse> search(String keyword) {
        if (keyword == null || keyword.trim().isEmpty()) {
            return List.of();
        }
        return households.searchByKeyword(keyword.trim()).stream()
                .map(this::toResponse)
                .toList();
    }

    private Household requireActive(Integer id) {
        Household household = households.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + id));
        if (household.getStatus() != HouseholdStatus.ACTIVE) {
            throw new InvalidRequestException(
                    "Household has ended; ended households can only be viewed");
        }
        return household;
    }

    private String resolveCode(String requested) {
        if (requested == null || requested.isBlank()) {
            return "HH-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        }
        if (households.findByHouseholdCode(requested).isPresent()) {
            throw new InvalidRequestException("Household code already exists");
        }
        return requested.trim();
    }

    private static Optional<PopulationChange> latestChange(List<PopulationChange> changes, LocalDate asOf) {
        return changes.stream()
                .filter(c -> c.getChangeType() != null && c.getChangeType() != ChangeType.CHANGE_INFO)
                .filter(c -> c.getStartDate() != null && !c.getStartDate().isAfter(asOf))
                .max(java.util.Comparator.comparing(PopulationChange::getStartDate)
                        .thenComparing(c -> c.getCreatedAt() == null
                                ? LocalDateTime.MIN : c.getCreatedAt()));
    }

    private static String requireText(String raw, String message) {
        if (raw == null || raw.trim().isEmpty()) {
            throw new InvalidRequestException(message);
        }
        return raw.trim();
    }

    private static void addChange(Map<String, String[]> changes, String field,
                                  Object oldValue, Object newValue) {
        String before = oldValue == null ? null : oldValue.toString();
        String after = newValue == null ? null : newValue.toString();
        if (!Objects.equals(before, after)) {
            changes.put(field, new String[]{before, after});
        }
    }

    private static String describe(Map<String, String[]> changes) {
        return changes.entrySet().stream()
                .map(e -> e.getKey() + ": " + e.getValue()[0] + " -> " + e.getValue()[1])
                .collect(Collectors.joining("; "));
    }

    private HouseholdResponse toResponse(Household household) {
        List<Resident> members = residents.findAllByHouseholdId(household.getId());
        boolean ended = household.getStatus() == HouseholdStatus.ENDED;
        // UC005: số cư dân chỉ tính người còn cư trú với hộ đang sinh sống; để trống với hộ đã kết thúc.
        Integer residentCount = ended ? null : (int) members.stream()
                .filter(r -> ResidencyService.derive(changesOf(r.getId()), LocalDate.now()).isResiding())
                .count();
        List<PopulationChange> householdChanges = populationChanges.findAllByHouseholdId(household.getId());
        return new HouseholdResponse(
                household.getId(),
                household.getHouseholdCode(),
                household.getApartmentNumber(),
                household.getAreaM2(),
                household.getAddress(),
                household.getOwnerName(),
                household.getPhoneNumber(),
                household.getRegistrationDate(),
                residentCount,
                household.getCreatedAt(),
                members.stream().map(ResponseMappers::toResidentResponse).toList(),
                donations.findAllByHouseholdId(household.getId()).stream()
                        .map(ResponseMappers::toDonationResponse).toList(),
                feeCollections.findAllByHouseholdId(household.getId()).stream()
                        .map(ResponseMappers::toFeeCollectionResponse).toList(),
                (householdChanges == null ? List.<PopulationChange>of() : householdChanges).stream()
                        .map(ResponseMappers::toPopulationChangeResponse).toList(),
                household.getStatus(),
                ended ? household.getEndedDate() : null,
                household.getContactEmail(),
                headNameOf(household, members),
                household.getVersion());
    }
}
