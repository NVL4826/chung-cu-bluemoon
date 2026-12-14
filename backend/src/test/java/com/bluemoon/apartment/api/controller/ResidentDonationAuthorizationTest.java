package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;
import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * UC043 kênh cư dân đi qua đăng nhập/JWT thật (không @WithMockUser): role RESIDENT không
 * tồn tại trên UserRole nên controller chỉ cần đã xác thực; "là cư dân" được chốt ở tầng
 * AccountScope — tài khoản phải gắn hồ sơ còn cư trú và chỉ thao tác trong hộ mình.
 * Lưu ý cấu hình bảo mật hiện tại không đặt authenticationEntryPoint riêng nên request
 * chưa đăng nhập nhận 403 (như SecurityWiringTest) thay vì 401.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ResidentDonationAuthorizationTest {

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
    private DonationCampaignRepository campaigns;
    @Autowired
    private DonationRepository donations;
    @Autowired
    private PopulationChangeRepository populationChanges;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private DonationCampaign campaign;
    private AppUser residentAccountA;
    private AppUser residentAccountB;
    private Donation donationOfB;

    @BeforeEach
    void seed() {
        campaign = campaigns.save(DonationCampaign.builder()
                .name("Tet gifts integration").description("integration")
                .startDate(LocalDate.now().minusDays(1)).endDate(LocalDate.now().plusDays(5))
                .status(DonationCampaignStatus.OPEN).build());

        Household householdA = households.save(household("HH-INT-A", "A101"));
        Household householdB = households.save(household("HH-INT-B", "A102"));
        Household householdEnded = households.save(household("HH-INT-C", "A103"));

        Resident residentA = residents.save(resident(householdA, "Resident A"));
        Resident residentB = residents.save(resident(householdB, "Resident B"));
        Resident residentEnded = residents.save(resident(householdEnded, "Resident Ended"));
        populationChanges.save(PopulationChange.builder()
                .resident(residentEnded).household(householdEnded)
                .changeType(ChangeType.MOVE_OUT).startDate(LocalDate.now().minusDays(1))
                .isApproved(true).build());

        residentAccountA = users.save(account("resident.a", Set.of(UserRole.USER), residentA));
        residentAccountB = users.save(account("resident.b", Set.of(UserRole.USER), residentB));
        users.save(account("ended.user", Set.of(UserRole.USER), residentEnded));
        users.save(account("plain.user", Set.of(UserRole.USER), null));
        users.save(account("plain.admin", Set.of(UserRole.ADMIN), null));
        users.save(account("root.admin", Set.of(UserRole.SUPER_ADMIN), null));

        donationOfB = donations.save(Donation.builder()
                .household(householdB).donationCampaign(campaign)
                .amount(100_000.0).registrationStatus(DonationRegistrationStatus.REGISTERED)
                .build());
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
    void residentUserCanUseAllFourEndpointsThroughRealLogin() throws Exception {
        String token = loginToken("resident.a");

        mockMvc.perform(get("/api/v1/resident/donations/campaigns/{id}", campaign.getId())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("NOT_REGISTERED"));

        MvcResult registered = mockMvc.perform(post("/api/v1/resident/donations/campaigns/{id}/register", campaign.getId())
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amountVnd\":300000}"))
                .andExpect(status().isCreated())
                .andReturn();
        Matcher idMatcher = Pattern.compile("\"id\"\\s*:\\s*(\\d+)")
                .matcher(registered.getResponse().getContentAsString());
        if (!idMatcher.find()) {
            throw new AssertionError("No donation id in register response");
        }
        int donationId = Integer.parseInt(idMatcher.group(1));

        mockMvc.perform(put("/api/v1/resident/donations/{id}/amount", donationId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amountVnd\":400000}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/resident/donations/{id}/cancel", donationId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    void unauthenticatedRequestIsRejected() throws Exception {
        mockMvc.perform(get("/api/v1/resident/donations/campaigns/{id}", campaign.getId()))
                .andExpect(status().isForbidden());
    }

    @Test
    void accountsWithoutResidingResidentProfileAreBlocked() throws Exception {
        // ADMIN thường không gắn hồ sơ: bị chặn ở AccountScope, không phải nhờ role.
        mockMvc.perform(get("/api/v1/resident/donations/campaigns/{id}", campaign.getId())
                        .header("Authorization", "Bearer " + loginToken("plain.admin")))
                .andExpect(status().isBadRequest());

        // USER chưa gắn hồ sơ cư dân.
        mockMvc.perform(get("/api/v1/resident/donations/campaigns/{id}", campaign.getId())
                        .header("Authorization", "Bearer " + loginToken("plain.user")))
                .andExpect(status().isBadRequest());

        // SUPER_ADMIN root cũng không gắn hồ sơ nên bị chặn như cũ.
        mockMvc.perform(get("/api/v1/resident/donations/campaigns/{id}", campaign.getId())
                        .header("Authorization", "Bearer " + loginToken("root.admin")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void endedResidencyCannotLoginButPreMoveOutTokenIsBlockedAtEndpoint() throws Exception {
        // BR-NV02-08: hồ sơ đã kết thúc cư trú từ trước thì không mở được phiên mới (401).
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"ended.user\",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isUnauthorized());

        // Token cấp khi còn cư trú: sau khi chuyển đi, tầng phạm vi hộ chặn ở endpoint (400).
        String token = loginToken("resident.b");
        Resident residentB = users.findByUsername("resident.b").orElseThrow().getResident();
        populationChanges.save(PopulationChange.builder()
                .resident(residentB).household(residentB.getHousehold())
                .changeType(ChangeType.MOVE_OUT).startDate(LocalDate.now())
                .isApproved(true).build());

        mockMvc.perform(get("/api/v1/resident/donations/campaigns/{id}", campaign.getId())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
    }

    @Test
    void residentCannotModifyAnotherHouseholdsDonation() throws Exception {
        String token = loginToken("resident.a");

        mockMvc.perform(put("/api/v1/resident/donations/{id}/amount", donationOfB.getId())
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amountVnd\":1}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/v1/resident/donations/{id}/cancel", donationOfB.getId())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
    }
}
