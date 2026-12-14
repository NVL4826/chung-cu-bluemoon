package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.entity.VehicleFee;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.repository.VehicleFeeRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import com.bluemoon.apartment.domain.vocabulary.TicketType;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Kênh cư dân xem phí phương tiện của hộ mình qua JWT thật: GET phí xe mở cho USER nhưng
 * service thu hẹp về xe thuộc hộ của tài khoản (AccountScope); mọi thao tác ghi
 * (tạo/sửa/xoá/đánh dấu đã nộp/gia hạn) vẫn chỉ dành cho ADMIN/SUPER_ADMIN.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ResidentVehicleFeeAuthorizationTest {

    private static final String PASSWORD = "ResidentPass1";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private AppUserRepository users;
    @Autowired
    private HouseholdRepository households;
    @Autowired
    private ResidentRepository residents;
    @Autowired
    private VehicleRepository vehicles;
    @Autowired
    private VehicleFeeRepository vehicleFees;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private Vehicle vehicleA;
    private Vehicle vehicleB;
    private VehicleFee feeA;
    private VehicleFee feeB;

    @BeforeEach
    void seed() {
        Household householdA = households.save(household("HH-VF-A", "B101"));
        Household householdB = households.save(household("HH-VF-B", "B102"));

        users.save(account("vf.resident.a", Set.of(UserRole.USER),
                residents.save(resident(householdA, "Resident A"))));
        users.save(account("vf.resident.b", Set.of(UserRole.USER),
                residents.save(resident(householdB, "Resident B"))));
        users.save(account("vf.admin", Set.of(UserRole.ADMIN), null));

        vehicleA = vehicles.save(Vehicle.builder()
                .household(householdA).licensePlate("29A-11111")
                .type(VehicleType.MOTORBIKE).isActive(true).build());
        vehicleB = vehicles.save(Vehicle.builder()
                .household(householdB).licensePlate("29A-22222")
                .type(VehicleType.CAR).isActive(true).build());

        feeA = vehicleFees.save(fee(vehicleA));
        feeB = vehicleFees.save(fee(vehicleB));
    }

    private Household household(String code, String apartmentNumber) {
        return Household.builder()
                .householdCode(code).apartmentNumber(apartmentNumber)
                .areaM2(80.0).address("1 Integration Street").ownerName("Owner " + code)
                .phoneNumber("0901000000").registrationDate(LocalDateTime.now())
                .build();
    }

    private Resident resident(Household household, String name) {
        return Resident.builder()
                .household(household).fullName(name)
                .dateOfBirth(LocalDate.of(1990, 1, 1)).gender(Gender.FEMALE)
                .relationshipWithOwner(RelationshipType.OWNER).isOwner(true)
                .build();
    }

    private AppUser account(String username, Set<UserRole> roles, Resident resident) {
        return AppUser.builder()
                .id(UUID.randomUUID().toString())
                .username(username).password(passwordEncoder.encode(PASSWORD))
                .email(username + "@example.com").name(username)
                .roles(roles).resident(resident)
                .build();
    }

    private VehicleFee fee(Vehicle vehicle) {
        return VehicleFee.builder()
                .vehicle(vehicle).monthYear("2026-12").ticketType(TicketType.MONTHLY)
                .amount(100_000.0).isPaid(false)
                .validFrom(LocalDate.of(2026, 12, 1)).validTo(LocalDate.of(2026, 12, 31))
                .build();
    }

    private String loginToken(String username) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        Matcher matcher = Pattern.compile("\"token\"\\s*:\\s*\"([^\"]+)\"")
                .matcher(result.getResponse().getContentAsString());
        if (!matcher.find()) {
            throw new AssertionError("No token in login response for " + username);
        }
        return matcher.group(1);
    }

    @Test
    void residentListsOnlyOwnHouseholdVehicleFees() throws Exception {
        String token = loginToken("vf.resident.a");

        mockMvc.perform(get("/api/v1/vehicle-fees").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.content[0].id").value(feeA.getId()))
                .andExpect(jsonPath("$.data.content[0].vehicleId").value(vehicleA.getId()));

        mockMvc.perform(get("/api/v1/vehicle-fees/vehicle/{id}", vehicleA.getId())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(1));
    }

    @Test
    void residentCannotAccessAnotherHouseholdsVehicleFees() throws Exception {
        String token = loginToken("vf.resident.a");

        mockMvc.perform(get("/api/v1/vehicle-fees/vehicle/{id}", vehicleB.getId())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/v1/vehicle-fees/{id}", feeB.getId())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/v1/vehicle-fees/{id}", feeA.getId())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    void residentCannotMutateVehicleFees() throws Exception {
        String token = loginToken("vf.resident.a");

        mockMvc.perform(patch("/api/v1/vehicle-fees/{id}/mark-as-paid", feeA.getId())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/vehicle-fees")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"vehicleId\":" + vehicleA.getId()
                                + ",\"monthYear\":\"2027-01\",\"ticketType\":\"MONTHLY\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminStillSeesEveryHouseholdVehicleFees() throws Exception {
        String token = loginToken("vf.admin");

        mockMvc.perform(get("/api/v1/vehicle-fees/vehicle/{id}", vehicleB.getId())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].id").value(feeB.getId()));
    }
}
