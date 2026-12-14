package com.bluemoon.apartment.api.request;

import java.time.LocalDateTime;

/** Callback giả lập từ cổng thanh toán (môi trường thật nối gateway ở đây). */
public record QrConfirmRequest(Boolean gatewaySuccess, LocalDateTime paidAt, String gatewayTxCode) {
}
