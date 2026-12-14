package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.common.security.TokenProvider;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.FeeTypeRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Set;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ControllerSliceTest {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private TokenProvider tokens;
    @Autowired
    private AppUserRepository users;
    @Autowired
    private HouseholdRepository households;
    @Autowired
    private ResidentRepository residents;
    @Autowired
    private FeeTypeRepository feeTypes;
    @Autowired
    private DonationCampaignRepository campaigns;
    @Autowired
    private DonationRepository donations;

    private String bearer;

    @BeforeEach
    void setUp() {
        users.save(AppUser.builder().id(UUID.randomUUID().toString()).username("tester")
                .password("unused").email("tester@example.com").name("Tester")
                .roles(Set.of(UserRole.ADMIN)).build());
        bearer = "Bearer " + tokens.createToken("tester", Set.of(UserRole.ADMIN));
    }

    private Household saveHousehold(String code) {
        return households.save(Household.builder().householdCode(code).apartmentNumber("A-1")
                .areaM2(80.0).address("1 Street").ownerName("Owner " + code).phoneNumber("0909123456")
                .registrationDate(LocalDateTime.now()).build());
    }

    @Test
    void authRegisterLoginAndValidateFlow() throws Exception {
        MvcResult registered = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"newbie\",\"password\":\"secret-password\","
                                + "\"email\":\"newbie@example.com\",\"name\":\"New Bie\","
                                + "\"phoneNumber\":\"0901234567\",\"birthYear\":1990,"
                                + "\"apartmentNumber\":\"101\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.message").value("Registration submitted; account awaits activation"))
                .andReturn();

        // UC021: tài khoản tự đăng ký chờ kích hoạt nên chưa đăng nhập được (UC016 4a).
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"newbie\",\"password\":\"secret-password\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Account is not activated yet"));
    }

    @Test
    void householdCrudValidationAndSearch() throws Exception {
        MvcResult created = mockMvc.perform(post("/api/v1/households")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"householdCode\":\"HH-API\",\"apartmentNumber\":\"B-2\",\"areaM2\":70.0,"
                                + "\"address\":\"2 Street\",\"ownerName\":\"Api Owner\",\"phoneNumber\":\"0911222333\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Household created successfully"))
                .andExpect(jsonPath("$.data.householdCode").value("HH-API"))
                .andExpect(jsonPath("$.data.residentCount").value(0))
                .andReturn();

        Integer id = com.jayway.jsonpath.JsonPath.read(created.getResponse().getContentAsString(), "$.data.id");

        mockMvc.perform(get("/api/v1/households/" + id).header("Authorization", bearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.apartmentNumber").value("B-2"));

        mockMvc.perform(get("/api/v1/households/search").header("Authorization", bearer)
                        .param("keyword", "api owner"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].householdCode").value("HH-API"));

        mockMvc.perform(post("/api/v1/households")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"apartmentNumber\":\"\",\"areaM2\":-1,\"address\":\"\","
                                + "\"ownerName\":\"\",\"phoneNumber\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Apartment number cannot be empty"));

        mockMvc.perform(get("/api/v1/households/99999").header("Authorization", bearer))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Household not found with id: 99999"));
    }

    @Test
    void feeTypeCreateDuplicateTrimAndActiveList() throws Exception {
        // UC027: tên được cắt khoảng trắng đầu/cuối; mô tả tùy chọn; cách tính dự kiến bắt buộc.
        String body = "{\"name\":\"  Parking  \",\"description\":\"Monthly parking\","
                + "\"calculationType\":\"PER_VEHICLE\"}";
        mockMvc.perform(post("/api/v1/fee-types").header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.name").value("Parking"))
                .andExpect(jsonPath("$.data.calculationType").value("PER_VEHICLE"))
                .andExpect(jsonPath("$.data.active").value(true));

        mockMvc.perform(post("/api/v1/fee-types").header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Fee type with name Parking already exists"));

        mockMvc.perform(get("/api/v1/fee-types/active").header("Authorization", bearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].name").value("Parking"));
    }

    @Test
    void feeCollectionCreateAndStatistics() throws Exception {
        Household household = saveHousehold("HH-GEN");
        var managementFee = feeTypes.save(FeeType.builder().name("Management").description("Monthly")
                .calculationType(com.bluemoon.apartment.domain.vocabulary.FeeCalculationType.PER_AREA)
                .active(true).build());

        // Danh mục không chứa đơn giá nên khoản thu lập lẻ phải nhập số tiền cụ thể (BR-NV03-02).
        mockMvc.perform(post("/api/v1/fee-collections").header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"householdId\":" + household.getId() + ",\"feeTypeId\":"
                                + managementFee.getId() + ",\"yearMonth\":\"2026-12\",\"amount\":400.0}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.amount").value(400.0));

        mockMvc.perform(get("/api/v1/fee-collections/statistics/2026-12").header("Authorization", bearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.expectedAmount").value(400.0))
                .andExpect(jsonPath("$.data.collectedAmount").value(0.0))
                .andExpect(jsonPath("$.data.collectionRate").value(0.0));

        mockMvc.perform(get("/api/v1/fee-collections/year-month/2026-12").header("Authorization", bearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(1));
    }

    @Test
    void vehicleFeeConfigRawResponses() throws Exception {
        String body = "{\"vehicleType\":\"MOTORBIKE\",\"ticketType\":\"MONTHLY\",\"price\":80.0}";
        mockMvc.perform(post("/api/v1/vehicle-fee-configs").header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.price").value(80.0))
                .andExpect(jsonPath("$.success").doesNotExist());

        MvcResult listed = mockMvc.perform(get("/api/v1/vehicle-fee-configs").header("Authorization", bearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].ticketType").value("MONTHLY"))
                .andReturn();
        Integer id = com.jayway.jsonpath.JsonPath.read(listed.getResponse().getContentAsString(), "$[0].id");

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete(
                        "/api/v1/vehicle-fee-configs/" + id).header("Authorization", bearer))
                .andExpect(status().isNoContent());
    }

    @Test
    void utilityBillUsesSuccessEnvelopeAndMarkPaid() throws Exception {
        Household household = saveHousehold("HH-UTL");
        MvcResult created = mockMvc.perform(post("/api/v1/utility-bills")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"householdId\":" + household.getId() + ",\"monthYear\":\"2026-12\","
                                + "\"type\":\"WATER\",\"amount\":120.0}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Operation successful"))
                .andExpect(jsonPath("$.data.isPaid").value(false))
                .andReturn();
        Integer id = com.jayway.jsonpath.JsonPath.read(created.getResponse().getContentAsString(), "$.data.id");

        mockMvc.perform(patch("/api/v1/utility-bills/" + id + "/mark-as-paid").header("Authorization", bearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.isPaid").value(true))
                .andExpect(jsonPath("$.data.paidDate").exists());
    }

    @Test
    void graphqlHouseholdAndDonationStats() throws Exception {
        Household household = saveHousehold("HH-GQL");
        residents.save(Resident.builder().household(household).fullName("Graph Ql")
                .dateOfBirth(LocalDate.of(1995, 3, 3)).gender(Gender.FEMALE).idCardNumber("GQL-1")
                .relationshipWithOwner(RelationshipType.OWNER).isOwner(true).build());
        DonationCampaign campaign = campaigns.save(DonationCampaign.builder().name("Trees")
                .description("Plant trees").startDate(LocalDate.of(2026, 1, 1)).build());
        donations.save(Donation.builder().household(household).donationCampaign(campaign)
                .amount(75.0).donationDate(LocalDate.of(2026, 12, 5)).build());

        String householdQuery = "{\"query\":\"{ getHouseholdById(id: " + household.getId()
                + ") { householdCode residents { fullName isOwner } } }\"}";
        mockMvc.perform(post("/graphql").header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON).content(householdQuery))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.getHouseholdById.householdCode").value("HH-GQL"))
                .andExpect(jsonPath("$.data.getHouseholdById.residents[0].fullName").value("Graph Ql"));

        String statsQuery = "{\"query\":\"{ getDonationTotalByMonth(month: 12, year: 2026) "
                + "{ totalAmount totalDonations uniqueDonors averageAmount } }\"}";
        mockMvc.perform(post("/graphql").header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON).content(statsQuery))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.getDonationTotalByMonth.totalAmount").value(75.0))
                .andExpect(jsonPath("$.data.getDonationTotalByMonth.uniqueDonors").value(1));
    }
}
