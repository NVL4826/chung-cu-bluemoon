package com.bluemoon.apartment.api.response;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Kết quả UC045 — Tra cứu tình trạng nộp của hộ trong đợt thu (Ban quản trị): bảng tình
 * trạng nộp theo hộ trong một Đợt thu và chi tiết từng Khoản thu của hộ chọn. Thuần đọc.
 * Tổng theo hộ loại các Khoản thu đã bị vô hiệu do thay thế đợt (BR-NV04-02); không có
 * tổng toàn đợt ở UC045 (xem NV07 UC057/UC058) và không hiển thị căn cứ tính (xem UC035).
 */
public final class HouseholdPaymentStatus {
    private HouseholdPaymentStatus() {
    }

    /**
     * Một hộ có Khoản thu (chưa vô hiệu) trong đợt: số căn/chủ hộ snapshot tại phát hành,
     * tổng phải nộp/đã nộp/còn phải nộp, tình trạng tổng hợp cấp hộ và cột trạng thái hoá đơn
     * (NOT_CREATED/UNPAID/PARTIALLY_PAID/PAID/CANCELLED theo quy tắc ưu tiên Mục 1.3 UC045).
     */
    public record HouseholdRow(Integer householdId, String apartmentNumber, String headName,
                               long requiredVnd, long paidVnd, long outstandingVnd,
                               String status, String invoiceStatus) {
    }

    /** Danh sách hộ của đợt (bộ chọn hộ; không tổng toàn đợt). */
    public record View(String viewedAt, Integer feeBatchId, String feeBatchName,
                       List<HouseholdRow> rows) {
    }

    /** Ghi nhận nộp hiệu lực gần nhất bao phủ Khoản thu: hình thức, thời điểm, người ghi nhận (tiền mặt), mã giao dịch (QR nếu có). */
    public record LatestPayment(Integer paymentId, String method, LocalDateTime recordedAt,
                                String recordedBy, String gatewayTxCode) {
    }

    /** Giao dịch QR chưa chốt kết quả của Khoản thu (UC042) với đủ trường đã chốt ở luồng 6a. */
    public record UnfinishedQr(Integer qrTransactionId, String gatewayTxCode, LocalDateTime createdAt,
                               LocalDateTime expiresAt, long amountVnd, String status) {
    }

    /**
     * Một Khoản thu trong chi tiết hộ. Tình trạng: PAID/UNPAID theo ghi nhận hiệu lực,
     * REPLACED khi Khoản thu đã bị vô hiệu do thay thế đợt (vẫn hiển thị số tiền đã lập).
     * Khoản đã bị vô hiệu không còn ghi nhận nộp/giao dịch QR.
     */
    public record Item(Integer feeCollectionId, Integer feeTypeId, String feeTypeName,
                       long requiredVnd, LocalDate dueDate, String status,
                       LatestPayment latestEffectivePayment,
                       List<UnfinishedQr> unfinishedQrTransactions) {
    }

    /** Một ghi nhận nộp đã huỷ bao phủ Khoản thu (lịch sử chỉ hiển thị ở UC045 trong phạm vi đợt thu). */
    public record CancelledPayment(Integer paymentId, Integer feeCollectionId, String feeTypeName,
                                   String method, LocalDateTime recordedAt,
                                   String cancelReason, String cancelledBy, LocalDateTime cancelledAt,
                                   Long amountVnd) {
    }

    /** Chi tiết hộ trong đợt: từng Khoản thu kèm ghi nhận hiệu lực gần nhất, giao dịch QR chưa chốt và lịch sử ghi nhận đã huỷ. */
    public record Detail(Integer feeBatchId, String feeBatchName, Integer householdId,
                         String apartmentNumber, String headName,
                         long requiredVnd, long paidVnd, long outstandingVnd,
                         String status, String invoiceStatus,
                         List<Item> items, List<UnfinishedQr> unfinishedQrTransactions,
                         List<CancelledPayment> cancelledPayments) {
    }
}
