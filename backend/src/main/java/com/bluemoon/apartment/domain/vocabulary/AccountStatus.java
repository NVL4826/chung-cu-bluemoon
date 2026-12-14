package com.bluemoon.apartment.domain.vocabulary;

/** Trạng thái tài khoản cư dân (SRS NV02): chờ kích hoạt, đang hoạt động, bị khóa, đã hủy. */
public enum AccountStatus {
    PENDING_ACTIVATION,
    ACTIVE,
    LOCKED,
    CANCELLED
}
