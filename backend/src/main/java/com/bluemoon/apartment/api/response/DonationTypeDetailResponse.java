package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;

import java.time.LocalDate;
import java.util.List;

/** UC029: chi tiết Loại đóng góp kèm mọi Đợt đóng góp thuộc loại này. */
public record DonationTypeDetailResponse(DonationTypeResponse donationType, List<CampaignBrief> campaigns) {

    public record CampaignBrief(Integer id, String name, LocalDate startDate, LocalDate endDate,
                                DonationCampaignStatus status) {
    }
}
