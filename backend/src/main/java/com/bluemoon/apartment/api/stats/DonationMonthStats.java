package com.bluemoon.apartment.api.stats;

/** Stats-service variant: monthly donation extremes. */
public record DonationMonthStats(
        int month,
        int year,
        double totalAmount,
        double averageAmount,
        double highestDonation,
        double lowestDonation,
        int donationCount) {
}
