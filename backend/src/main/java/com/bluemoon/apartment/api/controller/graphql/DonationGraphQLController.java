package com.bluemoon.apartment.api.controller.graphql;

import com.bluemoon.apartment.api.response.DonationCampaignSummary;
import com.bluemoon.apartment.api.response.DonationMonthlyTotal;
import com.bluemoon.apartment.api.response.DonationResponse;
import com.bluemoon.apartment.api.response.HouseholdDonationBreakdown;
import com.bluemoon.apartment.application.service.DonationService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.stereotype.Controller;

import java.util.List;

@Slf4j
@Controller
public class DonationGraphQLController {
    private final DonationService donations;

    public DonationGraphQLController(DonationService donations) {
        this.donations = donations;
    }

    @QueryMapping
    public List<DonationResponse> getDonationsByHousehold(@Argument Integer householdId) {
        log.info("GraphQL: Fetching donations for household: {}", householdId);
        return donations.listByHousehold(householdId);
    }

    @QueryMapping
    public List<DonationResponse> getDonationsByCampaign(@Argument Integer campaignId) {
        log.info("GraphQL: Fetching donations for campaign: {}", campaignId);
        return donations.listByCampaign(campaignId);
    }

    @QueryMapping
    public HouseholdDonationBreakdown getHouseholdDonationStatsByMonth(
            @Argument Integer month, @Argument Integer year) {
        log.info("GraphQL: Fetching household donation stats for {}/{}", month, year);
        return donations.householdBreakdownByMonth(month, year);
    }

    @QueryMapping
    public DonationMonthlyTotal getDonationTotalByMonth(
            @Argument Integer month, @Argument Integer year) {
        log.info("GraphQL: Fetching donation total stats for {}/{}", month, year);
        return donations.monthlyTotal(month, year);
    }

    @QueryMapping
    public List<DonationCampaignSummary> getDonationStatsByType(
            @Argument String startDate, @Argument String endDate) {
        log.info("GraphQL: Fetching donation stats by type from {} to {}", startDate, endDate);
        return donations.campaignSummaries(startDate, endDate);
    }
}
