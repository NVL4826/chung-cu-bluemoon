package com.bluemoon.apartment.api.response;

import java.util.List;

/** Monthly donation breakdown per household as exposed by the donation endpoints. */
public record HouseholdDonationBreakdown(
        Integer month,
        Integer year,
        List<HouseholdDonationDetail> householdDetails,
        Double totalAmount,
        Integer totalDonations,
        Integer participatingHouseholds) {

    public record HouseholdDonationDetail(
            Integer householdId,
            String householdCode,
            String apartmentNumber,
            Double totalAmount,
            Integer donationCount) {
    }
}
