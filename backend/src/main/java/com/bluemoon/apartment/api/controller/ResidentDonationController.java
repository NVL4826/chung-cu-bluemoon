package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.UpdateDonationAmountRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.DonationRegistrationView;
import com.bluemoon.apartment.api.response.DonationResponse;
import com.bluemoon.apartment.application.service.AccountScope;
import com.bluemoon.apartment.application.service.DonationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * UC043: cư dân đăng ký/sửa/huỷ đóng góp tự nguyện trong phạm vi hộ của mình.
 * Nhất quán các endpoint tự phục vụ cư dân khác: chỉ cần đã đăng nhập — "là cư dân" được
 * xác định bằng liên kết hồ sơ ở AccountScope.requireHousehold() (tài khoản phải gắn hồ sơ
 * cư trú còn hiệu lực), không phải role; role RESIDENT không tồn tại trên UserRole.
 */
@RestController
@RequestMapping("/api/v1/resident/donations")
@PreAuthorize("isAuthenticated()")
public class ResidentDonationController {
    private final DonationService donations;
    private final AccountScope accountScope;

    public ResidentDonationController(DonationService donations, AccountScope accountScope) {
        this.donations = donations;
        this.accountScope = accountScope;
    }

    @GetMapping("/campaigns/{campaignId}")
    public ResponseEntity<ApiResponse<DonationRegistrationView>> status(@PathVariable Integer campaignId) {
        var household = accountScope.requireHousehold();
        return ResponseEntity.ok(new ApiResponse<>(true, "Registration status retrieved successfully",
                donations.registrationView(campaignId, household.getId())));
    }

    @PostMapping("/campaigns/{campaignId}/register")
    public ResponseEntity<ApiResponse<DonationResponse>> register(@PathVariable Integer campaignId,
                                                                 @RequestBody @Valid UpdateDonationAmountRequest request) {
        var household = accountScope.requireHousehold();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Donation registered successfully",
                        donations.registerForHousehold(campaignId, household.getId(), request.amountVnd())));
    }

    @PutMapping("/{id}/amount")
    public ResponseEntity<ApiResponse<DonationResponse>> updateAmount(@PathVariable Integer id,
                                                                     @RequestBody @Valid UpdateDonationAmountRequest request) {
        var household = accountScope.requireHousehold();
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation amount updated successfully",
                donations.updateAmountForHousehold(id, household.getId(), request.amountVnd(), request.version())));
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<ApiResponse<DonationResponse>> cancel(@PathVariable Integer id) {
        var household = accountScope.requireHousehold();
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation registration cancelled successfully",
                donations.cancelRegistrationForHousehold(id, household.getId())));
    }
}
