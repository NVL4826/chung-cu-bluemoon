package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.CancelPaymentRequest;
import com.bluemoon.apartment.api.request.CashPaymentRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.PaymentResponse;
import com.bluemoon.apartment.application.service.PaymentService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/payments")
public class PaymentController {
    private final PaymentService payments;

    public PaymentController(PaymentService payments) {
        this.payments = payments;
    }

    @PostMapping("/cash")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<PaymentResponse>> recordCash(@Valid @RequestBody CashPaymentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Payment recorded successfully",
                        payments.recordCash(request.invoiceId(), request.feeCollectionIds())));
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<PaymentResponse>> cancel(@PathVariable Integer id,
                                                               @Valid @RequestBody CancelPaymentRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Payment cancelled successfully",
                payments.cancelPayment(id, request)));
    }
}
