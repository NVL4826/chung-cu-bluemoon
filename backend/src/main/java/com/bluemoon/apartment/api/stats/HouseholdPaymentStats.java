package com.bluemoon.apartment.api.stats;

/** Stats-service variant: how many households paid in a month. */
public record HouseholdPaymentStats(
        int month,
        int year,
        int totalHouseholds,
        int paidHouseholds,
        int unpaidHouseholds,
        double paidPercentage) {
}
