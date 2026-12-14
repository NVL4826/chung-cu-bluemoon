package com.bluemoon.apartment.domain.vocabulary;

/** Vòng đời Đợt đóng góp (SRS NV03/UC038): soạn, đang mở, đã đóng, đã hủy soạn. */
public enum DonationCampaignStatus {
    DRAFT,
    OPEN,
    CLOSED,
    DRAFT_CANCELLED
}
