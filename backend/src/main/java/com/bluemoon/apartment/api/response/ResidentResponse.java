package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record ResidentResponse(
        Integer id,
        Integer householdId,
        String householdCode,
        String fullName,
        LocalDate dateOfBirth,
        Gender gender,
        String idCardNumber,
        RelationshipType relationshipWithOwner,
        Boolean isOwner,
        String phoneNumber,
        String email,
        LocalDateTime createdAt) {
}
