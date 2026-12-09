package com.bluemoon.apartment.application.service;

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
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class PopulationChangeService {
    private final PopulationChangeRepository changes;
    private final ResidentRepository residents;
    private final HouseholdRepository households;

    public PopulationChangeService(PopulationChangeRepository changes, ResidentRepository residents,
                                   HouseholdRepository households) {
        this.changes = changes;
        this.residents = residents;
        this.households = households;
    }

    public PopulationChangeResponse create(PopulationChangeRequest request) {
        Resident resident = residents.findById(request.residentId())
                .orElseThrow(() -> new EntityNotFoundException("Resident not found with id: " + request.residentId()));
        Household household = request.householdId() != null
                ? households.findById(request.householdId())
                        .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + request.householdId()))
                : resident.getHousehold();
        requireValidRange(request);

        PopulationChange saved = changes.save(PopulationChange.builder()
                .resident(resident)
                .household(household)
                .changeType(request.changeType())
                .startDate(request.startDate())
                .endDate(request.endDate())
                .reason(request.reason())
                .destinationAddress(request.destinationAddress())
                .sourceAddress(request.sourceAddress())
                .isApproved(false)
                .createdBy(CurrentUser.currentUsername())
                .build());
        return ResponseMappers.toPopulationChangeResponse(saved);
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

    @Transactional(readOnly = true)
    public List<PopulationChangeResponse> listPending() {
        return changes.findAllByIsApproved(false).stream()
                .map(ResponseMappers::toPopulationChangeResponse)
                .toList();
    }

    public PopulationChangeResponse approve(Integer id) {
        PopulationChange change = load(id);
        if (Boolean.TRUE.equals(change.getIsApproved())) {
            throw new InvalidRequestException("Population change is already approved");
        }
        change.setIsApproved(true);
        return ResponseMappers.toPopulationChangeResponse(changes.save(change));
    }

    /** Rejecting deletes the record; the pre-delete snapshot is returned, as in the reference flow. */
    public PopulationChangeResponse reject(Integer id) {
        PopulationChange change = load(id);
        if (Boolean.TRUE.equals(change.getIsApproved())) {
            throw new InvalidRequestException("Cannot reject an already approved population change");
        }
        PopulationChangeResponse snapshot = ResponseMappers.toPopulationChangeResponse(change);
        changes.delete(change);
        return snapshot;
    }

    public PopulationChangeResponse update(Integer id, PopulationChangeRequest request) {
        PopulationChange change = load(id);
        if (Boolean.TRUE.equals(change.getIsApproved())) {
            throw new InvalidRequestException("Cannot update an approved population change");
        }

        if (!request.residentId().equals(change.getResident().getId())) {
            change.setResident(residents.findById(request.residentId())
                    .orElseThrow(() -> new EntityNotFoundException("Resident not found with id: " + request.residentId())));
        }
        if (request.householdId() != null && !request.householdId().equals(change.getHousehold().getId())) {
            change.setHousehold(households.findById(request.householdId())
                    .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + request.householdId())));
        }
        requireValidRange(request);

        change.setChangeType(request.changeType());
        change.setStartDate(request.startDate());
        change.setEndDate(request.endDate());
        change.setReason(request.reason());
        change.setDestinationAddress(request.destinationAddress());
        change.setSourceAddress(request.sourceAddress());
        return ResponseMappers.toPopulationChangeResponse(changes.save(change));
    }

    public void delete(Integer id) {
        PopulationChange change = load(id);
        if (Boolean.TRUE.equals(change.getIsApproved())) {
            throw new InvalidRequestException("Cannot delete an approved population change");
        }
        changes.deleteById(id);
    }

    private PopulationChange load(Integer id) {
        return changes.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Population change not found with id: " + id));
    }

    private void requireValidRange(PopulationChangeRequest request) {
        if (request.endDate() != null && request.startDate() != null
                && request.startDate().isAfter(request.endDate())) {
            throw new InvalidRequestException("Start date must be before end date");
        }
    }
}
