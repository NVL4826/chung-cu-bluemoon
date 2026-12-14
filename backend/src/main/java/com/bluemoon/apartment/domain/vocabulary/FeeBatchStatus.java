package com.bluemoon.apartment.domain.vocabulary;

/** Vòng đời Đợt thu (SRS NV03/UC034): soạn, đã phát hành, đã đóng, đã hủy soạn. */
public enum FeeBatchStatus {
    DRAFT,
    ISSUED,
    CLOSED,
    DRAFT_CANCELLED
}
