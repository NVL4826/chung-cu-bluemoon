package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ResidentRequest;
import com.bluemoon.apartment.api.response.ResidentResponse;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.validation.ContactValidator;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;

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
        return residents.findById(id)
                .map(ResponseMappers::toResidentResponse)
                .orElseThrow(() -> new EntityNotFoundException("Resident not found with id: " + id));
    }

    @Transactional(readOnly = true)
    public Page<ResidentResponse> listAll(Pageable pageable) {
        return residents.findAll(pageable).map(ResponseMappers::toResidentResponse);
    }

    @Transactional(readOnly = true)
    public List<ResidentResponse> listByHousehold(Integer householdId) {
        if (!households.existsById(householdId)) {
            throw new EntityNotFoundException("Household not found with id: " + householdId);
        }
        return residents.findAllByHouseholdId(householdId).stream()
                .map(ResponseMappers::toResidentResponse)
                .toList();
    }

    public ResidentResponse update(Integer id, ResidentRequest request) {
        Resident resident = residents.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Resident not found with id: " + id));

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
                .filter(r -> (r.getFullName() != null && r.getFullName().contains(keyword))
                        || (r.getIdCardNumber() != null && r.getIdCardNumber().contains(keyword)))
                .map(ResponseMappers::toResidentResponse)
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
