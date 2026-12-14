package com.bluemoon.apartment.api.response;

/** UC043: bốn trạng thái đăng ký của hộ trong một đợt đóng góp. */
public record DonationRegistrationView(
        Integer campaignId,
        String campaignName,
        Integer householdId,
        String status,
        Integer donationId,
        Double amount) {
}
