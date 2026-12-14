package com.bluemoon.apartment.domain.vocabulary;

/**
 * Cách tính dự kiến của một Loại khoản thu (SRS UC027/BR-NV03-03):
 * theo diện tích căn hộ, cố định theo phương tiện, hoặc nhập số tiền thu hộ theo hộ.
 * Đơn giá/cấu hình tiền nhập ở Đợt thu (UC033).
 */
public enum FeeCalculationType {
    PER_AREA,
    PER_VEHICLE,
    COLLECTION_ON_BEHALF
}
