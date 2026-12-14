package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ExtendTemporaryResidenceRequest;
import com.bluemoon.apartment.api.request.PopulationChangeRequest;
import com.bluemoon.apartment.api.response.PopulationChangeResponse;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * UC009: biến động nhân khẩu có hiệu lực ngay khi Ban quản trị lưu — không có bước duyệt, không
 * sửa/xoá biến động (SRS NV01). Service kiểm tra cận ngày, lý do bắt buộc, điều kiện theo loại
 * biến động và ghi vết cùng giao dịch.
 */
@Service
@Transactional
public class PopulationChangeService {
    private final PopulationChangeRepository changes;
    private final ResidentRepository residents;
    private final HouseholdRepository households;
    private final HistoryRecordService history;

    public PopulationChangeService(PopulationChangeRepository changes, ResidentRepository residents,
                                   HouseholdRepository households, HistoryRecordService history) {
        this.changes = changes;
        this.residents = residents;
        this.households = households;
        this.history = history;
    }

    public PopulationChangeResponse create(PopulationChangeRequest request) {
        Resident resident = residents.findById(request.residentId())
                .orElseThrow(() -> new EntityNotFoundException("Resident not found with id: " + request.residentId()));
        // C2 (UC009): ghi nhận biến động trên hồ sơ đã thay đổi phải tải lại hồ sơ.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(request.version(), resident.getVersion(), "Resident");
        Household household = request.householdId() != null
                ? households.findById(request.householdId())
                        .orElseThrow(() -> new EntityNotFoundException(
                                "Household not found with id: " + request.householdId()))
                : resident.getHousehold();
        if (household == null) {
            throw new InvalidRequestException("Resident does not belong to any household");
        }
        if (household.getStatus() != HouseholdStatus.ACTIVE) {
            throw new InvalidRequestException(
                    "Household has ended; population changes cannot be recorded");
        }

        LocalDate start = requireStart(request.startDate());
        String reason = requireReason(request.reason());
        if (start.getYear() < resident.getDateOfBirth().getYear()) {
            throw new InvalidRequestException(
                    "Effective date must not be before the resident's birth year");
        }
        validateByType(request, resident, household, start);

        boolean outsideStay = (request.changeType() == ChangeType.MOVE_IN
                || request.changeType() == ChangeType.TEMPORARY_RESIDENCE)
                && isOutsideHousehold(resident, household);
        if (outsideStay) {
            resident.setHousehold(household);
            residents.save(resident);
        }
        if (request.changeType() == ChangeType.END_TEMPORARY_RESIDENCE && openTemporaryFromOutside(
                resident, household).isPresent()) {
            // Đợt mở từ ngoài hộ kết thúc thì cư dân về đã chuyển đi, không còn thuộc hộ (SRS UC009).
            resident.setHousehold(null);
            residents.save(resident);
        }

        PopulationChange saved = changes.save(PopulationChange.builder()
                .resident(resident)
                .household(household)
                .changeType(request.changeType())
                .startDate(start)
                .endDate(request.endDate())
                .reason(reason)
                .destinationAddress(trimOrNull(request.destinationAddress()))
                .sourceAddress(trimOrNull(request.sourceAddress()))
                .isApproved(true)
                .fromOutsideHousehold(outsideStay)
                .createdBy(CurrentUser.currentUsername())
                .build());
        history.recordAction("PopulationChange", saved.getId(), "CREATE",
                "resident: " + resident.getFullName()
                        + "; type: " + request.changeType()
                        + "; startDate: " + start
                        + (request.endDate() == null ? "" : "; endDate: " + request.endDate())
                        + "; reason: " + reason);
        return ResponseMappers.toPopulationChangeResponse(saved);
    }

    /**
     * UC009 luồng 4e/4e.1 (gia hạn tạm trú): trong cửa sổ 15 ngày trước ngày kết thúc dự kiến
     * đến trước ngày đó (so với ngày ghi nhận = hôm nay), cập nhật ngày kết thúc của đợt đang mở
     * kèm ghi vết, không sinh biến động. Ngày mới phải sau ngày kết thúc hiện tại (trùng cũng là
     * lỗi) và không quá 02 năm sau ngày kết thúc hiện tại.
     */
    public PopulationChangeResponse extendTemporaryResidence(ExtendTemporaryResidenceRequest request) {
        Resident resident = residents.findById(request.residentId())
                .orElseThrow(() -> new EntityNotFoundException("Resident not found with id: " + request.residentId()));
        // C2 (UC009): gia hạn trên hồ sơ đã thay đổi phải tải lại hồ sơ.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(request.version(), resident.getVersion(), "Resident");
        Household household = request.householdId() != null
                ? households.findById(request.householdId())
                        .orElseThrow(() -> new EntityNotFoundException(
                                "Household not found with id: " + request.householdId()))
                : resident.getHousehold();
        if (household == null) {
            throw new InvalidRequestException("Resident does not belong to any household");
        }
        if (household.getStatus() != HouseholdStatus.ACTIVE) {
            throw new InvalidRequestException(
                    "Household has ended; population changes cannot be recorded");
        }
        LocalDate today = LocalDate.now();
        PopulationChange open = latestChange(
                changes.findAllByHouseholdId(household.getId()).stream()
                        .filter(c -> c.getResident().getId().equals(resident.getId()))
                        .toList(), today)
                .filter(c -> c.getChangeType() == ChangeType.TEMPORARY_RESIDENCE)
                .orElseThrow(() -> new InvalidRequestException(
                        "Resident does not have an open temporary residence period in this household"));
        LocalDate currentEnd = open.getEndDate();
        if (currentEnd == null) {
            throw new InvalidRequestException(
                    "Open temporary residence period has no expected end date to extend");
        }
        if (today.isBefore(currentEnd.minusDays(15))) {
            throw new InvalidRequestException(
                    "Chưa đến thời hạn gia hạn tạm trú (cửa sổ 15 ngày trước ngày kết thúc dự kiến)");
        }
        if (today.isAfter(currentEnd)) {
            throw new InvalidRequestException(
                    "Temporary residence period has already ended; register a new period instead");
        }
        LocalDate newEnd = request.newEndDate();
        if (newEnd == null || !newEnd.isAfter(currentEnd)) {
            throw new InvalidRequestException("New end date must be after the current end date");
        }
        if (newEnd.isAfter(currentEnd.plusYears(2))) {
            throw new InvalidRequestException(
                    "New end date must not exceed 2 years after the current end date");
        }
        open.setEndDate(newEnd);
        PopulationChange saved = changes.save(open);
        history.recordAction("PopulationChange", saved.getId(), "EXTEND_TEMPORARY_RESIDENCE",
                "resident: " + resident.getFullName() + "; endDate: " + currentEnd + " -> " + newEnd);
        return ResponseMappers.toPopulationChangeResponse(saved);
    }

    private void validateByType(PopulationChangeRequest request, Resident resident,
                                Household household, LocalDate start) {
        ChangeType type = request.changeType();
        LocalDate householdStart = householdStart(household);
        Optional<PopulationChange> latestInHousehold =
                latestChange(changes.findAllByHouseholdId(household.getId()).stream()
                        .filter(c -> c.getResident().getId().equals(resident.getId()))
                        .toList(), start);
        if (latestInHousehold.isPresent() && start.isBefore(latestInHousehold.get().getStartDate())) {
            throw new InvalidRequestException(
                    "Effective date must not be before the resident's latest change in this household");
        }

        switch (type) {
            case BIRTH -> {
                if (!start.equals(resident.getDateOfBirth())) {
                    throw new InvalidRequestException(
                            "Birth date must match the resident's date of birth");
                }
                requireNotBeforeHousehold(start, householdStart);
            }
            case MOVE_IN -> requireNotBeforeHousehold(start, householdStart);
            case TEMPORARY_RESIDENCE, TEMPORARY_ABSENCE -> {
                validateTemporary(request, start);
                if (isOutsideHousehold(resident, household)) {
                    requireNotBeforeHousehold(start, householdStart);
                }
            }
            case END_TEMPORARY_RESIDENCE, END_TEMPORARY_ABSENCE -> {
                ChangeType openType = type == ChangeType.END_TEMPORARY_RESIDENCE
                        ? ChangeType.TEMPORARY_RESIDENCE : ChangeType.TEMPORARY_ABSENCE;
                Optional<PopulationChange> open = latestChange(
                        changes.findAllByHouseholdId(household.getId()).stream()
                                .filter(c -> c.getResident().getId().equals(resident.getId()))
                                .toList(), LocalDate.now())
                        .filter(c -> c.getChangeType() == openType);
                if (open.isEmpty()) {
                    throw new InvalidRequestException(
                            "Resident does not have an open temporary period in this household");
                }
                if (!start.isAfter(open.get().getStartDate())) {
                    throw new InvalidRequestException(
                            "End date must be after the temporary period start date");
                }
            }
            case MOVE_OUT, DEATH -> {
                if (Boolean.TRUE.equals(resident.getIsOwner())) {
                    throw new InvalidRequestException(
                            "Moving out or recording death of the head requires choosing a new head or ending the household");
                }
            }
            case CHANGE_INFO -> throw new InvalidRequestException(
                    "CHANGE_INFO is not a population change type recorded by UC009");
        }
    }

    private void validateTemporary(PopulationChangeRequest request, LocalDate start) {
        LocalDate end = request.endDate();
        if (end == null) {
            return;
        }
        if (!end.isAfter(start)) {
            throw new InvalidRequestException("Temporary end date must be after the start date");
        }
        if (!end.isAfter(LocalDate.now())) {
            throw new InvalidRequestException("Temporary end date must be in the future");
        }
        if (end.isAfter(start.plusYears(2))) {
            throw new InvalidRequestException(
                    "Temporary period must not exceed 2 years per registration");
        }
    }

    private static boolean isOutsideHousehold(Resident resident, Household household) {
        return resident.getHousehold() == null
                || !Objects.equals(household.getId(), resident.getHousehold().getId());
    }

    private Optional<PopulationChange> openTemporaryFromOutside(Resident resident, Household household) {
        return latestChange(changes.findAllByHouseholdId(household.getId()).stream()
                .filter(c -> c.getResident().getId().equals(resident.getId()))
                .toList(), LocalDate.now())
                .filter(c -> c.getChangeType() == ChangeType.TEMPORARY_RESIDENCE)
                .filter(c -> Boolean.TRUE.equals(c.getFromOutsideHousehold()))
                .filter(c -> c.getEndDate() == null || c.getEndDate().isAfter(LocalDate.now()));
    }

    private LocalDate householdStart(Household household) {
        return changes.findAllByHouseholdId(household.getId()).stream()
                .filter(c -> c.getChangeType() == ChangeType.MOVE_IN
                        || c.getChangeType() == ChangeType.BIRTH)
                .map(PopulationChange::getStartDate)
                .filter(Objects::nonNull)
                .min(LocalDate::compareTo)
                .orElseGet(() -> household.getRegistrationDate() == null
                        ? LocalDate.now() : household.getRegistrationDate().toLocalDate());
    }

    private static void requireNotBeforeHousehold(LocalDate start, LocalDate householdStart) {
        if (start.isBefore(householdStart)) {
            throw new InvalidRequestException(
                    "Effective date must not be before the household start date");
        }
    }

    private static LocalDate requireStart(LocalDate start) {
        if (start == null) {
            throw new InvalidRequestException("Effective date cannot be null");
        }
        if (start.isAfter(LocalDate.now())) {
            throw new InvalidRequestException("Effective date must not be in the future");
        }
        return start;
    }

    private static String requireReason(String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            throw new InvalidRequestException("Reason cannot be empty");
        }
        return raw.trim();
    }

    private static String trimOrNull(String raw) {
        return raw == null || raw.isBlank() ? null : raw.trim();
    }

    private static Optional<PopulationChange> latestChange(List<PopulationChange> changes, LocalDate asOf) {
        return changes.stream()
                .filter(c -> c.getChangeType() != null && c.getChangeType() != ChangeType.CHANGE_INFO)
                .filter(c -> c.getStartDate() != null && !c.getStartDate().isAfter(asOf))
                .max(Comparator.comparing(PopulationChange::getStartDate)
                        .thenComparing(c -> c.getCreatedAt() == null
                                ? LocalDateTime.MIN : c.getCreatedAt()));
    }

    @Transactional(readOnly = true)
    public PopulationChangeResponse getById(Integer id) {
        return changes.findById(id)
                .map(ResponseMappers::toPopulationChangeResponse)
                .orElseThrow(() -> new EntityNotFoundException("Population change not found with id: " + id));
    }

    @Transactional(readOnly = true)
    public Page<PopulationChangeResponse> listAll(Pageable pageable) {
        return changes.findAll(pageable).map(ResponseMappers::toPopulationChangeResponse);
    }

    @Transactional(readOnly = true)
    public List<PopulationChangeResponse> listByResident(Integer residentId) {
        if (!residents.existsById(residentId)) {
            throw new EntityNotFoundException("Resident not found with id: " + residentId);
        }
        return changes.findAllByResidentId(residentId).stream()
                .map(ResponseMappers::toPopulationChangeResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PopulationChangeResponse> listByHousehold(Integer householdId) {
        if (!households.existsById(householdId)) {
            throw new EntityNotFoundException("Household not found with id: " + householdId);
        }
        return changes.findAllByHouseholdId(householdId).stream()
                .map(ResponseMappers::toPopulationChangeResponse)
                .toList();
    }
}
