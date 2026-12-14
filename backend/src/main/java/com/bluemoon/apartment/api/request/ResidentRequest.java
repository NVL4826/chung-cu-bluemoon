package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Past;

import java.time.LocalDate;

public record ResidentRequest(
        @NotNull(message = "Household ID cannot be null") Integer householdId,
        @NotBlank(message = "Full name cannot be empty") String fullName,
        @NotNull(message = "Date of birth cannot be null") @Past(message = "Date of birth must be in the past") LocalDate dateOfBirth,
        @NotNull(message = "Gender cannot be null") Gender gender,
        String idCardNumber,
        @NotNull(message = "Relationship type cannot be null") RelationshipType relationshipWithOwner,
        @NotNull(message = "Owner status cannot be null") Boolean isOwner,
        String phoneNumber,
        String email,
        // C2: phiên bản mong đợi để chống sửa đồng thời (null = không kiểm ở tầng service; @Version vẫn bảo vệ ở tầng flush).
        Integer version) {

    public ResidentRequest(Integer householdId, String fullName, LocalDate dateOfBirth, Gender gender,
                           String idCardNumber, RelationshipType relationshipWithOwner, Boolean isOwner,
                           String phoneNumber, String email) {
        this(householdId, fullName, dateOfBirth, gender, idCardNumber, relationshipWithOwner, isOwner,
                phoneNumber, email, null);
    }
}
