package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.CreateQrInvoiceRequest;
import com.bluemoon.apartment.api.request.QrConfirmRequest;
import com.bluemoon.apartment.api.request.QrRefundRequest;
import com.bluemoon.apartment.api.request.QrResolveRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.QrTransactionResponse;
import com.bluemoon.apartment.application.service.QrPaymentService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/qr")
public class QrPaymentController {
    private final QrPaymentService qrPayments;

    public QrPaymentController(QrPaymentService qrPayments) {
        this.qrPayments = qrPayments;
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<QrTransactionResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "QR transaction retrieved successfully", qrPayments.getById(id)));
    }

    @PostMapping("/invoice/{invoiceId}")
    public ResponseEntity<ApiResponse<QrTransactionResponse>> createForInvoice(@PathVariable Integer invoiceId,
            @RequestBody(required = false) CreateQrInvoiceRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "QR transaction created successfully",
                        qrPayments.createForInvoice(invoiceId,
                                request == null ? null : request.feeCollectionIds())));
    }

    @PostMapping("/donation/{donationId}")
    public ResponseEntity<ApiResponse<QrTransactionResponse>> createForDonation(@PathVariable Integer donationId) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "QR transaction created successfully",
                        qrPayments.createForDonation(donationId)));
    }

    /**
     * C3 (UC042): callback cổng dùng header X-QR-Callback-Token (xác thực riêng ở service);
     * không có header thì giữ đường cũ cho người dùng đã đăng nhập (kiểm phạm vi hộ).
     */
    @PostMapping("/{id}/confirm")
    public ResponseEntity<ApiResponse<QrTransactionResponse>> confirm(@PathVariable Integer id,
                                                                      @RequestBody QrConfirmRequest request,
                                                                      @org.springframework.web.bind.annotation.RequestHeader(
                                                                              value = "X-QR-Callback-Token",
                                                                              required = false) String callbackToken) {
        var result = callbackToken != null
                ? qrPayments.confirmFromGateway(id, request, callbackToken)
                : qrPayments.confirm(id, request);
        return ResponseEntity.ok(new ApiResponse<>(true, "QR transaction confirmed successfully", result));
    }

    @PostMapping("/{id}/expire")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<QrTransactionResponse>> expire(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "QR transaction expired successfully",
                qrPayments.expire(id)));
    }

    @PostMapping("/{id}/resolve")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<QrTransactionResponse>> resolve(@PathVariable Integer id,
                                                                      @Valid @RequestBody QrResolveRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "QR transaction resolved successfully",
                qrPayments.resolve(id, request.action())));
    }

    @PostMapping("/{id}/refund")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<QrTransactionResponse>> refund(@PathVariable Integer id,
                                                                     @Valid @RequestBody QrRefundRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "QR refund confirmed successfully",
                qrPayments.confirmRefund(id, request)));
    }
}
