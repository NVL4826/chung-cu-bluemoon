package com.bluemoon.apartment.domain.vocabulary;

/** Trạng thái phương tiện (SRS NV05): chờ xác minh, đang gửi, đã ngừng gửi, đã huỷ đăng ký. */
public enum VehicleStatus {
    PENDING_VERIFICATION,
    SENDING,
    STOPPED,
    CANCELLED
}
