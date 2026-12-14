package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.EndHouseholdRequest;
import com.bluemoon.apartment.api.request.HouseholdRequest;
import com.bluemoon.apartment.api.response.HouseholdResponse;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.validation.ContactValidator;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class HouseholdService {
    private final HouseholdRepository households;
    private final ResidentRepository residents;
    private final DonationRepository donations;
    private final FeeCollectionRepository feeCollections;
    private final PopulationChangeRepository populationChanges;
    private final HistoryRecordService history;

    public HouseholdService(HouseholdRepository households, ResidentRepository residents,
                            DonationRepository donations, FeeCollectionRepository feeCollections,
                            PopulationChangeRepository populationChanges, HistoryRecordService history) {
        this.households = households;
        this.residents = residents;
        this.donations = donations;
        this.feeCollections = feeCollections;
        this.populationChanges = populationChanges;
        this.history = history;
    }

    public HouseholdResponse create(HouseholdRequest request) {
        String code = request.householdCode();
        if (code == null || code.isBlank()) {
            code = "HH-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        } else if (households.findByHouseholdCode(code).isPresent()) {
            throw new InvalidRequestException("Household code already exists");
        }

        Household saved = households.save(Household.builder()
                .status(HouseholdStatus.ACTIVE)
                .householdCode(code)
                .apartmentNumber(request.apartmentNumber())
                .areaM2(request.areaM2())
                .address(request.address())
                .ownerName(request.ownerName())
                .phoneNumber(ContactValidator.normalizeIndividualPhone(request.phoneNumber()))
                .registrationDate(LocalDateTime.now())
                .createdBy(CurrentUser.currentUsername())
                .build());
        history.recordAction("Household", saved.getId(), "CREATE");
        return toResponse(saved);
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

    public HouseholdResponse update(Integer id, HouseholdRequest request) {
        Household household = households.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + id));

        if (request.householdCode() != null && !request.householdCode().equals(household.getHouseholdCode())) {
            if (households.findByHouseholdCode(request.householdCode()).isPresent()) {
                throw new InvalidRequestException("Household code already exists");
            }
            household.setHouseholdCode(request.householdCode());
        }

        household.setApartmentNumber(request.apartmentNumber());
        household.setAreaM2(request.areaM2());
        household.setAddress(request.address());
        household.setOwnerName(request.ownerName());
        household.setPhoneNumber(ContactValidator.normalizeIndividualPhone(request.phoneNumber()));
        Household saved = households.save(household);

        history.recordAction("Household", saved.getId(), "UPDATE");
        return toResponse(saved);
    }

    /**
     * Kết thúc hộ (SRS UC008): hộ chuyển Ended, mọi cư dân còn đang cư trú ghi biến động
     * chuyển đi gắn hộ với cùng ngày hiệu lực/lý do. Không xoá dữ liệu.
     */
    public HouseholdResponse endHousehold(Integer id, EndHouseholdRequest request) {
        Household household = households.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + id));
        if (household.getStatus() == HouseholdStatus.ENDED) {
            throw new InvalidRequestException("Household has already ended");
        }
        LocalDate endDate = request.endDate() == null ? LocalDate.now() : request.endDate();
        if (endDate.isAfter(LocalDate.now())) {
            throw new InvalidRequestException("End date must not be in the future");
        }
        String reason = request.reason().trim();
        household.setStatus(HouseholdStatus.ENDED);
        household.setEndedDate(endDate);
        household.setEndedReason(reason);
        Household saved = households.save(household);

        for (Resident member : residents.findAllByHouseholdId(id)) {
            var changes = populationChanges.findAllByResidentIdOrderByStartDateAscCreatedAtAsc(member.getId());
            if (ResidencyService.derive(changes, endDate).isResiding()) {
                populationChanges.save(PopulationChange.builder()
                        .resident(member)
                        .household(saved)
                        .changeType(ChangeType.MOVE_OUT)
                        .startDate(endDate)
                        .reason(reason)
                        .isApproved(true)
                        .createdBy(CurrentUser.currentUsername())
                        .build());
            }
        }
        history.recordAction("Household", saved.getId(), "END");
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

    private HouseholdResponse toResponse(Household household) {
        List<Resident> members = residents.findAllByHouseholdId(household.getId());
        return new HouseholdResponse(
                household.getId(),
                household.getHouseholdCode(),
                household.getApartmentNumber(),
                household.getAreaM2(),
                household.getAddress(),
                household.getOwnerName(),
                household.getPhoneNumber(),
                household.getRegistrationDate(),
                members.size(),
                household.getCreatedAt(),
                members.stream().map(ResponseMappers::toResidentResponse).toList(),
                donations.findAllByHouseholdId(household.getId()).stream()
                        .map(ResponseMappers::toDonationResponse).toList(),
                feeCollections.findAllByHouseholdId(household.getId()).stream()
                        .map(ResponseMappers::toFeeCollectionResponse).toList(),
                populationChanges.findAllByHouseholdId(household.getId()).stream()
                        .map(ResponseMappers::toPopulationChangeResponse).toList());
    }
}
