package com.bluemoon.apartment.api.graphql;

import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.graphql.tester.AutoConfigureGraphQlTester;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.graphql.test.tester.GraphQlTester;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;

@SpringBootTest
@AutoConfigureGraphQlTester
@Transactional
class GraphQLDateFieldTest {

    @Autowired
    private GraphQlTester graphQlTester;
    @Autowired
    private HouseholdRepository households;
    @Autowired
    private DonationCampaignRepository campaigns;
    @Autowired
    private DonationRepository donations;

    private Household seedHousehold() {
        return households.save(Household.builder()
                .householdCode("HH-DATE")
                .apartmentNumber("A-9")
                .areaM2(55.0)
                .address("9 Date Street")
                .ownerName("Date Owner")
                .phoneNumber("0909000000")
                .registrationDate(LocalDateTime.of(2026, 1, 15, 10, 30))
                .build());
    }

    @Test
    void householdQuery_shouldSerializeRegistrationDateField() {
        Household household = seedHousehold();

        graphQlTester.document("""
                query {
                  getHouseholdById(id: %d) {
                    householdCode
                    registrationDate
                  }
                }
                """.formatted(household.getId()))
                .execute()
                .path("getHouseholdById.registrationDate")
                .entity(String.class)
                .satisfies(value -> org.junit.jupiter.api.Assertions.assertTrue(
                        value.contains("2026-01-15"), "unexpected registrationDate: " + value));
    }

    @Test
    void donationsQuery_shouldSerializeDonationDateField() {
        Household household = seedHousehold();
        DonationCampaign campaign = campaigns.save(DonationCampaign.builder()
                .name("Date Campaign").description("d").startDate(LocalDate.of(2026, 1, 1)).build());
        donations.save(Donation.builder()
                .household(household).donationCampaign(campaign).amount(42.0)
                .donationDate(LocalDate.of(2026, 12, 5)).build());

        graphQlTester.document("""
                query {
                  getDonationsByHousehold(householdId: %d) {
                    id
                    amount
                    donationDate
                  }
                }
                """.formatted(household.getId()))
                .execute()
                .path("getDonationsByHousehold[0].donationDate")
                .entity(String.class)
                .isEqualTo("2026-12-05");
    }
}
