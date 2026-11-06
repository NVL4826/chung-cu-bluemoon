package com.bluemoon.apartment.api.stats;

import java.time.LocalDate;

/** Stats-service variant: campaign progress against its target. */
public record CampaignPerformanceStats(
        Integer campaignId,
        String campaignName,
        double totalAmount,
        int donationCount,
        LocalDate startDate,
        LocalDate endDate,
        double percentage) {
}
