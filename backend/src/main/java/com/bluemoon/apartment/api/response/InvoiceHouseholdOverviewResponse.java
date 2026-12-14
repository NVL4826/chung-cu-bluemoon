package com.bluemoon.apartment.api.response;

import java.util.List;

/** UC040 luồng 2a: Khoản thu chưa lập hoá đơn + Khoản đóng góp của chính hộ (cư dân). */
public record InvoiceHouseholdOverviewResponse(
        List<FeeCollectionResponse> unpaidNotInvoicedItems,
        List<InvoiceResponse.HouseholdDonationView> householdDonations) {
}
