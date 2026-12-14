package com.bluemoon.apartment.domain.vocabulary;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public enum ChangeType {
    MOVE_IN("Chuyển đến"),
    MOVE_OUT("Chuyển đi"),
    TEMPORARY_RESIDENCE("Tạm trú"),
    TEMPORARY_ABSENCE("Tạm vắng"),
    END_TEMPORARY_RESIDENCE("Kết thúc tạm trú"),
    END_TEMPORARY_ABSENCE("Kết thúc tạm vắng"),
    BIRTH("Sinh"),
    DEATH("Mất"),
    CHANGE_INFO("Thay đổi thông tin");

    private final String label;
}
