package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.response.ResidencyProfile;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Ownership;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.ApartmentRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.OwnershipRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * UC015: lập hồ sơ cư trú theo bốn phạm vi (toàn bộ/căn hộ/hộ/cư dân) trên dữ liệu đã ghi tại thời
 * điểm lập; trạng thái xác định tại cuối kỳ, riêng chủ hộ hiển thị tại thời điểm lập (ghi chú đầu hồ sơ);
 * kết xuất đúng bản xem trước (CSV thay cho định dạng tệp chi tiết thuộc SDD) và ghi nhật ký lập.
 */
@Service
@Transactional(readOnly = true)
public class ResidencyProfileService {
    private final ApartmentRepository apartments;
    private final OwnershipRepository ownerships;
    private final HouseholdRepository households;
    private final ResidentRepository residents;
    private final PopulationChangeRepository changes;
    private final HistoryRecordService history;

    public ResidencyProfileService(ApartmentRepository apartments, OwnershipRepository ownerships,
                                   HouseholdRepository households, ResidentRepository residents,
                                   PopulationChangeRepository changes, HistoryRecordService history) {
        this.apartments = apartments;
        this.ownerships = ownerships;
        this.households = households;
        this.residents = residents;
        this.changes = changes;
        this.history = history;
    }

    public ResidencyProfile build(String scope, Integer apartmentId, Integer householdId, Integer residentId,
                                  LocalDate fromDate, LocalDate toDate, String agencyName, String documentNumber,
                                  boolean includeContact, boolean includeChangeReason) {
        return build(scope, apartmentId, householdId, residentId, fromDate, toDate, agencyName,
                documentNumber, includeContact, includeChangeReason, null, null);
    }

    /**
     * C3 (UC015): như {@link #build(String, Integer, Integer, Integer, LocalDate, LocalDate, String, String,
     * boolean, boolean)} kèm phân trang khối căn hộ tùy chọn (trang 5/10/20 khối; tổng số liệu giữ toàn kỳ).
     */
    public ResidencyProfile build(String scope, Integer apartmentId, Integer householdId, Integer residentId,
                                  LocalDate fromDate, LocalDate toDate, String agencyName, String documentNumber,
                                  boolean includeContact, boolean includeChangeReason,
                                  Integer page, Integer size) {
        return build(scope, apartmentId, householdId, residentId, fromDate, toDate, agencyName, documentNumber,
                includeContact, includeContact, true, includeChangeReason, true, page, size);
    }

    /**
     * UC015 Mục 1.3: năm lựa chọn cột độc lập — liên hệ cá nhân, liên lạc cấp hộ, liên lạc chủ sở hữu,
     * lý do biến động, người ghi nhận. Mặc định lý do tắt, bốn cột còn lại bật.
     */
    public ResidencyProfile build(String scope, Integer apartmentId, Integer householdId, Integer residentId,
                                  LocalDate fromDate, LocalDate toDate, String agencyName, String documentNumber,
                                  boolean includePersonalContact, boolean includeHouseholdContact,
                                  boolean includeOwnerContact, boolean includeChangeReason,
                                  boolean includeRecordedBy,
                                  Integer page, Integer size) {
        if (scope == null || scope.isBlank()) {
            throw new InvalidRequestException("Scope is required");
        }
        if (fromDate == null || toDate == null) {
            throw new InvalidRequestException("From date and to date are required");
        }
        if (fromDate.isAfter(toDate)) {
            throw new InvalidRequestException("From date must not be after to date");
        }
        if (toDate.isAfter(LocalDate.now())) {
            throw new InvalidRequestException("To date must not be after today");
        }
        String normalizedScope = scope.trim().toUpperCase(java.util.Locale.ROOT);
        List<Apartment> scopeApartments = new ArrayList<>();
        List<Household> scopeHouseholds = new ArrayList<>();
        Resident selectedResident = null;
        String scopeLabel;

        switch (normalizedScope) {
            case "ALL" -> {
                scopeApartments.addAll(apartments.findAll());
                scopeHouseholds.addAll(households.findAll());
                scopeLabel = "Toan bo chung cu";
            }
            case "APARTMENT" -> {
                if (apartmentId == null) {
                    throw new InvalidRequestException("Apartment is required for the apartment scope");
                }
                Apartment apartment = apartments.findById(apartmentId)
                        .orElseThrow(() -> new EntityNotFoundException("Apartment not found with id: " + apartmentId));
                scopeApartments.add(apartment);
                scopeHouseholds.addAll(households.findAll().stream()
                        .filter(h -> h.getApartment() != null && h.getApartment().getId().equals(apartmentId))
                        .toList());
                scopeLabel = "Can ho " + apartment.getApartmentNumber();
            }
            case "HOUSEHOLD" -> {
                if (householdId == null) {
                    throw new InvalidRequestException("Household is required for the household scope");
                }
                Household household = households.findById(householdId)
                        .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + householdId));
                scopeHouseholds.add(household);
                if (household.getApartment() != null) {
                    scopeApartments.add(household.getApartment());
                }
                scopeLabel = "Ho tai can ho " + labelOf(household);
            }
            case "RESIDENT" -> {
                if (residentId == null) {
                    throw new InvalidRequestException("Resident is required for the resident scope");
                }
                selectedResident = residents.findById(residentId)
                        .orElseThrow(() -> new EntityNotFoundException("Resident not found with id: " + residentId));
                Integer residentKey = residentId;
                Set<Integer> householdIds = new HashSet<>();
                changes.findAllByResidentId(residentKey).stream()
                        .filter(c -> overlaps(c, fromDate, toDate))
                        .filter(c -> c.getHousehold() != null)
                        .forEach(c -> householdIds.add(c.getHousehold().getId()));
                if (selectedResident.getHousehold() != null) {
                    householdIds.add(selectedResident.getHousehold().getId());
                }
                for (Integer id : householdIds) {
                    households.findById(id).ifPresent(h -> {
                        scopeHouseholds.add(h);
                        if (h.getApartment() != null) {
                            scopeApartments.add(h.getApartment());
                        }
                    });
                }
                scopeLabel = "Cu dan " + selectedResident.getFullName();
            }
            default -> throw new InvalidRequestException("Unknown scope: " + scope);
        }

        if ("RESIDENT".equals(normalizedScope) && scopeHouseholds.isEmpty()) {
            throw new InvalidRequestException("Khong co du lieu trong ky da chon");
        }

        List<ResidencyProfile.ApartmentBlock> blocks = new ArrayList<>();
        Set<Integer> distinctResidents = new HashSet<>();
        long householdCount = 0;
        long memberRows = 0;
        for (Apartment apartment : scopeApartments.stream()
                .sorted(Comparator.comparing(Apartment::getFloor, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(Apartment::getApartmentNumber, Comparator.nullsLast(String::compareTo)))
                .toList()) {
            List<Household> inPeriod = scopeHouseholds.stream()
                    .filter(h -> h.getApartment() != null && h.getApartment().getId().equals(apartment.getId()))
                    .filter(h -> householdInPeriod(h, fromDate, toDate))
                    .sorted(Comparator.comparing(h -> h.getRegistrationDate(),
                            Comparator.nullsLast(Comparator.naturalOrder())))
                    .toList();
            List<ResidencyProfile.OwnerRow> owners = "RESIDENT".equals(normalizedScope) ? List.of()
                    : owners(apartment, fromDate, toDate, includeOwnerContact);
            List<ResidencyProfile.HouseholdBlock> householdBlocks = new ArrayList<>();
            for (Household household : inPeriod) {
                long[] counts = new long[2];
                ResidencyProfile.HouseholdBlock block = householdBlock(household, selectedResident, fromDate,
                        toDate, includePersonalContact, includeHouseholdContact, includeChangeReason,
                        includeRecordedBy, counts);
                if (block != null) {
                    householdBlocks.add(block);
                    householdCount++;
                    memberRows += counts[0];
                    distinctResidents.addAll(membersOf(household, selectedResident, fromDate, toDate)
                            .stream().map(Resident::getId).toList());
                }
            }
            // C3 (UC015): trạng thái căn hộ tại cuối kỳ — có hộ đang sống tại toDate hay không.
            boolean occupied = inPeriod.stream().anyMatch(h ->
                    (h.getRegistrationDate() == null || !h.getRegistrationDate().toLocalDate().isAfter(toDate))
                            && (h.getEndedDate() == null || h.getEndedDate().isAfter(toDate)));
            blocks.add(new ResidencyProfile.ApartmentBlock(apartment.getId(), apartment.getCode(),
                    apartment.getApartmentNumber(), apartment.getAreaM2(), apartment.getFloor(), apartment.getType(),
                    occupied ? "OCCUPIED" : "EMPTY", owners, householdBlocks));
        }
        if (blocks.isEmpty() && "ALL".equals(normalizedScope)) {
            throw new InvalidRequestException("Khong co du lieu trong ky da chon");
        }
        if (!householdsInPeriod(scopeHouseholds, scopeApartments, fromDate, toDate) && !"APARTMENT".equals(normalizedScope)
                && !"ALL".equals(normalizedScope)) {
            throw new InvalidRequestException("Khong co du lieu trong ky da chon");
        }
        ResidencyProfile full = new ResidencyProfile(normalizedScope, scopeLabel, fromDate, toDate,
                LocalDateTime.now(), CurrentUser.currentUsername(), trim(agencyName), trim(documentNumber),
                blocks.size(), householdCount, memberRows, distinctResidents.size(), blocks);
        if (size == null) {
            return full;
        }
        if (size != 5 && size != 10 && size != 20) {
            throw new InvalidRequestException("Page size must be one of 5, 10, 20");
        }
        int effectivePage = page == null ? 0 : Math.max(page, 0);
        int from = Math.min(effectivePage * size, blocks.size());
        int to = Math.min(from + size, blocks.size());
        return new ResidencyProfile(full.scope(), full.scopeLabel(), full.fromDate(), full.toDate(),
                full.createdAt(), full.createdBy(), full.agencyName(), full.documentNumber(),
                full.apartmentCount(), full.householdCount(), full.memberRowCount(),
                full.distinctResidentCount(), blocks.subList(from, to));
    }

    /** Kết xuất đúng bản xem trước thành CSV (bảng tính) và ghi nhật ký lập kèm loại tệp. */
    @Transactional
    public byte[] exportCsv(ResidencyProfile profile, boolean includeContact) {
        StringBuilder csv = new StringBuilder("\uFEFF");
        csv.append("Pham vi,").append(csv(profile.scopeLabel())).append('\n');
        csv.append("Ky,").append(profile.fromDate()).append(" - ").append(profile.toDate()).append('\n');
        csv.append("Thoi diem lap,").append(profile.createdAt()).append('\n');
        csv.append("Nguoi lap,").append(csv(profile.createdBy())).append('\n');
        if (profile.agencyName() != null) {
            csv.append("Co quan yeu cau,").append(csv(profile.agencyName())).append('\n');
        }
        if (profile.documentNumber() != null) {
            csv.append("So van ban,").append(csv(profile.documentNumber())).append('\n');
        }
        csv.append("So can ho,").append(profile.apartmentCount())
                .append(",So ho,").append(profile.householdCount())
                .append(",So dong nhan khau,").append(profile.memberRowCount())
                .append(",So cu dan khac nhau,").append(profile.distinctResidentCount()).append('\n');
        csv.append("So can,Chu ho,Ho ten,Nam sinh,Gioi tinh,Trang thai cuoi ky,Thuoc ho tu ngay");
        csv.append(includeContact ? ",Dien thoai,Email\n" : "\n");
        for (ResidencyProfile.ApartmentBlock block : profile.apartments()) {
            for (ResidencyProfile.HouseholdBlock household : block.households()) {
                for (ResidencyProfile.MemberRow member : household.members()) {
                    csv.append(csv(household.apartmentNumber())).append(',')
                            .append(csv(household.headName())).append(',')
                            .append(csv(member.fullName())).append(',')
                            .append(member.birthYear() == null ? "" : member.birthYear()).append(',')
                            .append(csv(member.gender())).append(',')
                            .append(csv(member.statusAtEnd() == null ? "" : member.statusAtEnd())).append(',')
                            .append(member.joinedAt() == null ? "" : member.joinedAt());
                    if (includeContact) {
                        csv.append(',').append(csv(member.phoneNumber()))
                                .append(',').append(csv(member.email()));
                    }
                    csv.append('\n');
                }
            }
        }
        history.recordAction("ResidencyProfile", (int) profile.apartmentCount(),
                "EXPORT scope=" + profile.scope() + ";from=" + profile.fromDate() + ";to=" + profile.toDate()
                        + ";agency=" + profile.agencyName() + ";document=" + profile.documentNumber()
                        + ";file=CSV");
        return csv.toString().getBytes(StandardCharsets.UTF_8);
    }

    /** C3 (UC015): kết xuất bản in (text thuần) đúng bản xem trước, kèm ghi nhật ký loại tệp PRINT. */
    @Transactional
    public byte[] exportPrint(ResidencyProfile profile, boolean includeContact) {
        StringBuilder out = new StringBuilder();
        out.append("HO SO CU TRU\n");
        out.append("Pham vi: ").append(profile.scopeLabel()).append('\n');
        out.append("Ky: ").append(profile.fromDate()).append(" - ").append(profile.toDate()).append('\n');
        out.append("Thoi diem lap: ").append(profile.createdAt()).append('\n');
        out.append("Nguoi lap: ").append(profile.createdBy()).append('\n');
        if (profile.agencyName() != null) {
            out.append("Co quan yeu cau: ").append(profile.agencyName()).append('\n');
        }
        if (profile.documentNumber() != null) {
            out.append("So van ban: ").append(profile.documentNumber()).append('\n');
        }
        out.append("So can ho: ").append(profile.apartmentCount())
                .append(", So ho: ").append(profile.householdCount())
                .append(", So dong nhan khau: ").append(profile.memberRowCount())
                .append(", So cu dan khac nhau: ").append(profile.distinctResidentCount()).append("\n");
        for (ResidencyProfile.ApartmentBlock block : profile.apartments()) {
            out.append("\nCAN ").append(block.apartmentNumber())
                    .append(" (").append(block.statusAtEnd()).append(")\n");
            for (ResidencyProfile.HouseholdBlock household : block.households()) {
                out.append("  Ho ").append(household.apartmentNumber())
                        .append(" [").append(household.statusAtEnd()).append("] chu ho: ")
                        .append(household.headName() == null ? "" : household.headName()).append('\n');
                if (household.members().isEmpty()) {
                    out.append("    (Khong co nhan khau trong ky)\n");
                }
                for (ResidencyProfile.MemberRow member : household.members()) {
                    out.append("    - ").append(member.fullName())
                            .append(" | Nam sinh: ").append(member.birthYear() == null ? "" : member.birthYear())
                            .append(" | Trang thai cuoi ky: ")
                            .append(member.statusAtEnd() == null ? "" : member.statusAtEnd())
                            .append(" | Thuoc ho tu: ")
                            .append(member.joinedAt() == null ? "" : member.joinedAt());
                    if (includeContact) {
                        out.append(" | Dien thoai: ").append(member.phoneNumber() == null ? "" : member.phoneNumber())
                                .append(" | Email: ").append(member.email() == null ? "" : member.email());
                    }
                    out.append('\n');
                }
            }
        }
        history.recordAction("ResidencyProfile", (int) profile.apartmentCount(),
                "EXPORT scope=" + profile.scope() + ";from=" + profile.fromDate() + ";to=" + profile.toDate()
                        + ";agency=" + profile.agencyName() + ";document=" + profile.documentNumber()
                        + ";file=PRINT");
        return out.toString().getBytes(StandardCharsets.UTF_8);
    }

    // ---------- helpers ----------

    private ResidencyProfile.HouseholdBlock householdBlock(Household household, Resident selectedResident,
                                                            LocalDate fromDate, LocalDate toDate,
                                                            boolean includePersonalContact,
                                                            boolean includeHouseholdContact,
                                                            boolean includeChangeReason, boolean includeRecordedBy,
                                                            long[] counts) {
        List<Resident> members = membersOf(household, selectedResident, fromDate, toDate);
        List<ResidencyProfile.MemberRow> rows = new ArrayList<>();
        String headName = household.getOwnerName();
        for (Resident resident : members) {
            rows.add(memberRow(household, resident, fromDate, toDate, includePersonalContact, includeChangeReason,
                    includeRecordedBy,
                    headName != null && headName.equals(resident.getFullName())));
        }
        counts[0] = rows.size();
        // C3 (UC015): hộ trong kỳ không có nhân khẩu vẫn hiện khối (không có dòng nhân khẩu) thay vì biến mất.
        boolean endedAtEnd = household.getEndedDate() != null && !household.getEndedDate().isAfter(toDate);
        return new ResidencyProfile.HouseholdBlock(household.getId(), labelOf(household),
                endedAtEnd ? HouseholdStatus.ENDED.name() : HouseholdStatus.ACTIVE.name(),
                household.getRegistrationDate(), endAt(household, toDate), headName,
                includeHouseholdContact ? household.getPhoneNumber() : null,
                includeHouseholdContact ? household.getContactEmail() : null, rows);
    }

    private List<Resident> membersOf(Household household, Resident only, LocalDate fromDate, LocalDate toDate) {
        List<Resident> source = only != null ? List.of(only) : residents.findAllByHouseholdId(household.getId());
        return source.stream()
                .filter(r -> only == null || r.getId().equals(only.getId()))
                .filter(r -> residentInPeriod(household, r, fromDate, toDate))
                .sorted(Comparator.comparing(Resident::getFullName))
                .toList();
    }

    private boolean residentInPeriod(Household household, Resident resident, LocalDate fromDate, LocalDate toDate) {
        List<PopulationChange> own = changes.findAllByResidentId(resident.getId()).stream()
                .filter(c -> c.getHousehold() != null && c.getHousehold().getId().equals(household.getId()))
                .toList();
        if (own.isEmpty()) {
            return householdInPeriod(household, fromDate, toDate);
        }
        return own.stream().anyMatch(c -> overlaps(c, fromDate, toDate));
    }

    private ResidencyProfile.MemberRow memberRow(Household household, Resident resident, LocalDate fromDate,
                                                  LocalDate toDate, boolean includeContact,
                                                  boolean includeChangeReason, boolean includeRecordedBy,
                                                  boolean head) {
        List<PopulationChange> own = changes.findAllByResidentId(resident.getId()).stream()
                .filter(c -> c.getHousehold() != null && c.getHousehold().getId().equals(household.getId()))
                .sorted(Comparator.comparing(PopulationChange::getStartDate,
                        Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        var status = ResidencyService.derive(own, toDate);
        PopulationChange departure = own.stream()
                .filter(c -> c.getStartDate() != null && c.getStartDate().isAfter(fromDate.minusDays(1))
                        && c.getStartDate().isBefore(toDate.plusDays(1)))
                .filter(c -> c.getChangeType() == ChangeType.MOVE_OUT || c.getChangeType() == ChangeType.DEATH
                        || c.getChangeType() == ChangeType.END_TEMPORARY_RESIDENCE)
                .reduce((a, b) -> b).orElse(null);
        List<ResidencyProfile.ChangeRow> historyRows = own.stream()
                .map(c -> new ResidencyProfile.ChangeRow(c.getChangeType() == null ? null : c.getChangeType().name(),
                        c.getStartDate(), c.getEndDate(),
                        includeChangeReason ? c.getReason() : null,
                        includeRecordedBy ? c.getCreatedBy() : null))
                .toList();
        return new ResidencyProfile.MemberRow(resident.getId(), resident.getFullName(),
                resident.getDateOfBirth() == null ? null : resident.getDateOfBirth().getYear(),
                resident.getGender() == null ? null : resident.getGender().name(),
                includeContact ? resident.getPhoneNumber() : null,
                includeContact ? resident.getEmail() : null,
                joinedAt(own, toDate),
                head || Boolean.TRUE.equals(resident.getIsOwner()),
                status == null ? null : status.name(),
                plannedEnd(own),
                departure == null ? null : departure.getChangeType().name(),
                departure == null ? null : departure.getStartDate(),
                historyRows,
                currentTemporaryStart(own, toDate));
    }

    private boolean householdInPeriod(Household household, LocalDate fromDate, LocalDate toDate) {
        LocalDate start = household.getRegistrationDate() == null ? null
                : household.getRegistrationDate().toLocalDate();
        LocalDate end = household.getEndedDate();
        boolean overlaps = (start == null || !start.isAfter(toDate)) && (end == null || !end.isBefore(fromDate));
        if (overlaps) {
            return true;
        }
        return changes.findAllByHouseholdId(household.getId()).stream().anyMatch(c -> {
            LocalDate d = c.getStartDate();
            return d != null && !d.isBefore(fromDate) && !d.isAfter(toDate);
        });
    }

    private boolean householdsInPeriod(List<Household> scopeHouseholds, List<Apartment> scopeApartments,
                                      LocalDate fromDate, LocalDate toDate) {
        return scopeHouseholds.stream().anyMatch(h -> householdInPeriod(h, fromDate, toDate));
    }

    private boolean overlaps(PopulationChange change, LocalDate fromDate, LocalDate toDate) {
        LocalDate start = change.getStartDate();
        LocalDate end = change.getEndDate();
        return (start == null || !start.isAfter(toDate)) && (end == null || !end.isBefore(fromDate));
    }

    private LocalDate joinedAt(List<PopulationChange> own, LocalDate toDate) {
        return own.stream()
                .filter(c -> c.getStartDate() != null && !c.getStartDate().isAfter(toDate))
                .filter(c -> c.getChangeType() == ChangeType.MOVE_IN || c.getChangeType() == ChangeType.BIRTH
                        || c.getChangeType() == ChangeType.TEMPORARY_RESIDENCE)
                .map(PopulationChange::getStartDate)
                .max(Comparator.naturalOrder())
                .orElse(own.isEmpty() ? null : own.get(own.size() - 1).getStartDate());
    }

    /** C3 (UC015): ngày bắt đầu đợt tạm đang mở tại cuối kỳ — đợt tạm gần nhất chưa kết thúc tại toDate. */
    private LocalDate currentTemporaryStart(List<PopulationChange> own, LocalDate toDate) {
        PopulationChange open = null;
        for (PopulationChange c : own) {
            if (c.getStartDate() == null || c.getStartDate().isAfter(toDate)) {
                continue;
            }
            if (c.getChangeType() == ChangeType.TEMPORARY_RESIDENCE
                    || c.getChangeType() == ChangeType.TEMPORARY_ABSENCE) {
                open = c;
            } else if (c.getChangeType() == ChangeType.END_TEMPORARY_RESIDENCE
                    || c.getChangeType() == ChangeType.END_TEMPORARY_ABSENCE
                    || c.getChangeType() == ChangeType.MOVE_OUT
                    || c.getChangeType() == ChangeType.DEATH) {
                open = null;
            }
        }
        if (open == null) {
            return null;
        }
        return open.getEndDate() == null || !open.getEndDate().isBefore(toDate) ? open.getStartDate() : null;
    }

    private LocalDate plannedEnd(List<PopulationChange> own) {
        return own.stream()
                .filter(c -> c.getChangeType() == ChangeType.TEMPORARY_RESIDENCE
                        || c.getChangeType() == ChangeType.TEMPORARY_ABSENCE)
                .map(PopulationChange::getEndDate)
                .filter(java.util.Objects::nonNull)
                .max(Comparator.naturalOrder())
                .orElse(null);
    }

    private LocalDate endAt(Household household, LocalDate toDate) {
        return household.getEndedDate() != null && !household.getEndedDate().isAfter(toDate)
                ? household.getEndedDate() : null;
    }

    private List<ResidencyProfile.OwnerRow> owners(Apartment apartment, LocalDate fromDate, LocalDate toDate,
                                                     boolean includeOwnerContact) {
        List<ResidencyProfile.OwnerRow> rows = new ArrayList<>();
        for (Ownership ownership : ownerships.findAllByApartmentIdOrderByStartDateDesc(apartment.getId())) {
            boolean startsInPeriod = ownership.getStartDate() != null && !ownership.getStartDate().isAfter(toDate);
            boolean endsInPeriod = ownership.getEndDate() != null && !ownership.getEndDate().isBefore(fromDate);
            if (!startsInPeriod && !endsInPeriod) {
                continue;
            }
            boolean effectiveAtEnd = (ownership.getStartDate() == null || !ownership.getStartDate().isAfter(toDate))
                    && (ownership.getEndDate() == null || ownership.getEndDate().isAfter(toDate));
            rows.add(new ResidencyProfile.OwnerRow(ownership.getOwnerType() == null ? null
                    : ownership.getOwnerType().name(), ownership.getName(),
                    includeOwnerContact ? ownership.getPhoneNumber() : null,
                    includeOwnerContact ? ownership.getEmail() : null, ownership.getStartDate(),
                    ownership.getEndDate() != null && !ownership.getEndDate().isAfter(toDate)
                            ? ownership.getEndDate() : null,
                    ownership.getEndReason(), ownership.getCreatedBy(), effectiveAtEnd));
        }
        rows.sort(Comparator.comparing(ResidencyProfile.OwnerRow::startDate,
                Comparator.nullsLast(Comparator.naturalOrder())));
        return rows;
    }

    private String labelOf(Household household) {
        if (household.getApartmentNumber() != null) {
            return household.getApartmentNumber();
        }
        return household.getApartment() == null ? "" : household.getApartment().getApartmentNumber();
    }

    private String trim(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private String csv(String value) {
        if (value == null) {
            return "";
        }
        String escaped = value.replace("\"", "\"\"");
        return escaped.contains(",") || escaped.contains("\n") ? "\"" + escaped + "\"" : escaped;
    }
}
