package com.bluemoon.apartment.api.response;

/** Per-campaign donation totals as exposed by the donation endpoints. */
public record DonationCampaignSummary(
        Integer campaignId,
        String campaignName,
        Double totalAmount,
        Integer donorCount,
        Double averageAmount) {
}
