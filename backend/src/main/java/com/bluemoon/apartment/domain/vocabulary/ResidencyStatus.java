package com.bluemoon.apartment.domain.vocabulary;

/** Trạng thái cư trú của hồ sơ cư dân, suy từ biến động gần nhất (SRS NV01, BR-NV01-10). */
public enum ResidencyStatus {
    PERMANENT,
    TEMPORARY_RESIDENCE,
    TEMPORARY_ABSENCE,
    ENDED;

    /** Đang cư trú gồm thường trú, tạm trú và tạm vắng còn hiệu lực. */
    public boolean isResiding() {
        return this != ENDED;
    }
}
