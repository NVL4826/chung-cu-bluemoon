package com.bluemoon.apartment.api.response;

/** Monthly donation aggregate as exposed by the donation endpoints. */
public record DonationMonthlyTotal(
        Integer month,
        Integer year,
        Double totalAmount,
        Integer totalDonations,
        Integer uniqueDonors,
        Double averageAmount) {
}
