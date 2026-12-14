package com.bluemoon.apartment.api.request;

import java.util.List;

/** UC042: tạo QR cho hoá đơn với danh sách Khoản thu được chọn (trống/null = toàn bộ khoản chưa nộp). */
public record CreateQrInvoiceRequest(List<Integer> feeCollectionIds) {
}
