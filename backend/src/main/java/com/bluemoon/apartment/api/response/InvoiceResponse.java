package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.InvoiceStatus;

import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
import com.bluemoon.apartment.domain.vocabulary.QrTransactionStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record InvoiceResponse(
        Integer id,
        String code,
        Integer feeBatchId,
        Integer householdId,
        String householdCode,
        InvoiceStatus status,
        Double totalAmount,
        double paidAmount,
        double remainingAmount,
        List<FeeCollectionResponse> items,
        List<PaymentResponse> payments,
        String cancelledReason,
        String cancelledBy,
        LocalDateTime cancelledAt,
        LocalDateTime createdAt,
        // UC040 chi tiết: mục Khoản thu chưa lập hoá đơn của hộ, phần Khoản đóng góp của hộ
        // (kèm giao dịch QR gần nhất từng khoản) và — chỉ BQT — lịch sử ghi nhận đóng góp đã huỷ.
        List<FeeCollectionResponse> unpaidNotInvoicedItems,
        List<HouseholdDonationView> householdDonations,
        List<CancelledDonationPaymentView> cancelledDonationPayments,
        // Phiên bản hiện tại để gửi lại khi huỷ hoá đơn (expectedVersion).
        Integer version) {

    public InvoiceResponse(Integer id, String code, Integer feeBatchId, Integer householdId,
                           String householdCode, InvoiceStatus status, Double totalAmount,
                           double paidAmount, double remainingAmount,
                           List<FeeCollectionResponse> items, List<PaymentResponse> payments,
                           String cancelledReason, String cancelledBy, LocalDateTime cancelledAt,
                           LocalDateTime createdAt) {
        this(id, code, feeBatchId, householdId, householdCode, status, totalAmount, paidAmount,
                remainingAmount, items, payments, cancelledReason, cancelledBy, cancelledAt, createdAt,
                List.of(), List.of(), List.of(), null);
    }

    /** UC040 bước 8: một Khoản đóng góp của hộ kèm trạng thái giao dịch QR gần nhất của khoản. */
    public record HouseholdDonationView(
            Integer donationId,
            Integer campaignId,
            String campaignName,
            long amountVnd,
            DonationRegistrationStatus registrationStatus,
            LocalDate donationDate,
            LocalDateTime recordedAt,
            QrTransactionStatus latestQrStatus,
            String latestQrGatewayTxCode,
            Long latestQrAmountVnd,
            LocalDateTime latestQrCreatedAt,
            LocalDateTime latestQrExpiresAt) {
    }

    /** UC040 bước 8 (chỉ BQT): một ghi nhận nộp đóng góp đã huỷ của hộ. */
    public record CancelledDonationPaymentView(
            Integer paymentId,
            Integer donationId,
            String campaignName,
            long amountVnd,
            String cancelReason,
            String cancelledBy,
            LocalDateTime cancelledAt,
            String recordedBy,
            LocalDateTime recordedAt) {
    }
}
