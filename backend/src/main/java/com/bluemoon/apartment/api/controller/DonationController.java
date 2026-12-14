package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.DonationRequest;
import com.bluemoon.apartment.api.request.RegisterDonationRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.DonationResponse;
import com.bluemoon.apartment.application.service.DonationService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/donations")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class DonationController {
    private final DonationService donations;

    public DonationController(DonationService donations) {
        this.donations = donations;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<DonationResponse>> create(@Valid @RequestBody DonationRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Donation created successfully", donations.create(request)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<DonationResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation retrieved successfully", donations.getById(id)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Page<DonationResponse>>> listAll(Pageable pageable) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donations retrieved successfully", donations.listAll(pageable)));
    }

    @GetMapping("/household/{householdId}")
    public ResponseEntity<ApiResponse<List<DonationResponse>>> listByHousehold(@PathVariable Integer householdId) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donations retrieved successfully", donations.listByHousehold(householdId)));
    }

    @GetMapping("/campaign/{campaignId}")
    public ResponseEntity<ApiResponse<List<DonationResponse>>> listByCampaign(@PathVariable Integer campaignId) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donations retrieved successfully", donations.listByCampaign(campaignId)));
    }

    /** UC044: hộ đã đăng ký chưa nộp trong đợt (lọc tùy chọn số căn/chủ hộ). */
    @GetMapping("/campaign/{campaignId}/registered-unpaid")
    public ResponseEntity<ApiResponse<List<DonationResponse>>> listRegisteredUnpaid(@PathVariable Integer campaignId,
            @org.springframework.web.bind.annotation.RequestParam(required = false) String apartmentNumber,
            @org.springframework.web.bind.annotation.RequestParam(required = false) String headName) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donations retrieved successfully",
                donations.listRegisteredUnpaid(campaignId, apartmentNumber, headName)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<DonationResponse>> update(@PathVariable Integer id,
                                                               @Valid @RequestBody DonationRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation updated successfully", donations.update(id, request)));
    }

    @PostMapping("/campaign/{campaignId}/register")
    public ResponseEntity<ApiResponse<DonationResponse>> register(@PathVariable Integer campaignId,
                                                                  @Valid @RequestBody RegisterDonationRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Donation registered successfully",
                        donations.register(campaignId, request.householdId(), request.amountVnd())));
    }

    @PostMapping("/{id}/pay")
    public ResponseEntity<ApiResponse<DonationResponse>> pay(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation payment recorded successfully",
                donations.payRegistered(id)));
    }

    @PostMapping("/{id}/cancel-registration")
    public ResponseEntity<ApiResponse<DonationResponse>> cancelRegistration(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation registration cancelled successfully",
                donations.cancelRegistration(id)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Integer id) {
        donations.delete(id);
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation deleted successfully", null));
    }
}
