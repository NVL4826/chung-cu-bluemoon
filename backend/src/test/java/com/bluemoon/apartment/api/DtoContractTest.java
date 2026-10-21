package com.bluemoon.apartment.api;

import com.bluemoon.apartment.api.request.HouseholdRequest;
import com.bluemoon.apartment.api.request.RegisterRequest;
import com.bluemoon.apartment.api.request.ResidentRequest;
import com.bluemoon.apartment.api.request.UserCreateRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.DonationMonthlyTotal;
import com.bluemoon.apartment.api.response.DonationResponse;
import com.bluemoon.apartment.api.stats.DonationMonthStats;
import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DtoContractTest {
    private static final Validator VALIDATOR =
            Validation.buildDefaultValidatorFactory().getValidator();

    private static final ObjectMapper MAPPER = new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS)
            .disable(DeserializationFeature.ADJUST_DATES_TO_CONTEXT_TIME_ZONE);

    private static Map<String, String> violationsOf(Object dto) {
        return VALIDATOR.validate(dto).stream()
                .collect(Collectors.toMap(v -> v.getPropertyPath().toString(), v -> v.getMessage()));
    }

    @Test
    void householdRequestKeepsValidationMessages() {
        Map<String, String> violations = violationsOf(
                new HouseholdRequest(null, "", -1.0, " ", "", null));

        assertEquals("Apartment number cannot be empty", violations.get("apartmentNumber"));
        assertEquals("Area must be positive", violations.get("areaM2"));
        assertEquals("Phone number cannot be empty", violations.get("phoneNumber"));
        assertFalse(violations.containsKey("householdCode"));
    }

    @Test
    void residentRequestRejectsFutureBirthday() {
        Map<String, String> violations = violationsOf(new ResidentRequest(
                1, "An", LocalDate.now().plusDays(1), Gender.MALE, "001",
                RelationshipType.OWNER, true));

        assertEquals("Date of birth must be in the past", violations.get("dateOfBirth"));
    }

    @Test
    void userCreateRequestEnforcesSizeAndEmail() {
        Map<String, String> violations = violationsOf(
                new UserCreateRequest("ab", "123", "not-an-email", "An", null));

        assertEquals("Username must be between 3 and 50 characters", violations.get("username"));
        assertEquals("Password must be at least 6 characters", violations.get("password"));
        assertEquals("Invalid email format", violations.get("email"));
    }

    @Test
    void registerDefaultsToUserRole() {
        assertEquals(Set.of(UserRole.USER),
                new RegisterRequest("a", "secret", "a@b.c", "A", null).roles());
        assertEquals(Set.of(UserRole.USER),
                new RegisterRequest("a", "secret", "a@b.c", "A", Set.of()).roles());
        assertEquals(Set.of(UserRole.ADMIN),
                new RegisterRequest("a", "secret", "a@b.c", "A", Set.of(UserRole.ADMIN)).roles());
    }

    @Test
    void jsonShapeAndDateFormatsAreStable() throws Exception {
        DonationResponse response = new DonationResponse(1, 2, "HH01", "A-1", 3, "Trees",
                50.0, LocalDate.of(2026, 12, 1), "alice", LocalDateTime.of(2026, 12, 1, 10, 15, 30));

        String json = MAPPER.writeValueAsString(response);
        assertTrue(json.contains("\"donationDate\":\"2026-12-01\""), json);
        assertTrue(json.contains("\"createdAt\":\"2026-12-01T10:15:30\""), json);
        assertTrue(json.contains("\"householdCode\":\"HH01\""), json);

        String envelope = MAPPER.writeValueAsString(ApiResponse.ok("payload"));
        assertTrue(envelope.contains("\"success\":true"), envelope);
        assertTrue(envelope.contains("\"message\":\"Operation successful\""), envelope);
        assertTrue(envelope.contains("\"data\":\"payload\""), envelope);
        assertTrue(envelope.contains("\"timestamp\":"), envelope);
        assertNotNull(ApiResponse.ok("x").timestamp());
    }

    @Test
    void requestsDeserializeFromJson() throws Exception {
        HouseholdRequest request = MAPPER.readValue(
                "{\"householdCode\":\"HH09\",\"apartmentNumber\":\"B-2\",\"areaM2\":80.5,"
                        + "\"address\":\"2 Street\",\"ownerName\":\"An\",\"phoneNumber\":\"0909\"}",
                HouseholdRequest.class);

        assertEquals("HH09", request.householdCode());
        assertEquals(80.5, request.areaM2());
        assertTrue(VALIDATOR.validate(request).isEmpty());
    }

    @Test
    void theTwoMonthlyDonationShapesStayDistinct() throws Exception {
        String endpointShape = MAPPER.writeValueAsString(
                new DonationMonthlyTotal(12, 2026, 100.0, 4, 3, 25.0));
        String statsShape = MAPPER.writeValueAsString(
                new DonationMonthStats(12, 2026, 100.0, 25.0, 60.0, 10.0, 4));

        assertTrue(endpointShape.contains("\"uniqueDonors\":3"), endpointShape);
        assertFalse(endpointShape.contains("highestDonation"), endpointShape);
        assertTrue(statsShape.contains("\"highestDonation\":60.0"), statsShape);
        assertFalse(statsShape.contains("uniqueDonors"), statsShape);
    }
}
