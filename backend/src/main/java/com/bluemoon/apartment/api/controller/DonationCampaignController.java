package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.DonationCampaignRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.DonationCampaignResponse;
import com.bluemoon.apartment.application.service.DonationCampaignService;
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
@RequestMapping("/api/v1/donation-campaigns")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class DonationCampaignController {
    private final DonationCampaignService campaigns;

    public DonationCampaignController(DonationCampaignService campaigns) {
        this.campaigns = campaigns;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<DonationCampaignResponse>> create(@Valid @RequestBody DonationCampaignRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Donation campaign created successfully", campaigns.create(request)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<DonationCampaignResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation campaign retrieved successfully", campaigns.getById(id)));
    }

    /** UC036: lọc theo tên/loại/trạng thái/khoảng ngày bắt đầu. */
    @GetMapping
    public ResponseEntity<ApiResponse<Page<DonationCampaignResponse>>> listAll(
            Pageable pageable,
            @org.springframework.web.bind.annotation.RequestParam(required = false) String name,
            @org.springframework.web.bind.annotation.RequestParam(required = false) Integer donationTypeId,
            @org.springframework.web.bind.annotation.RequestParam(required = false) String status,
            @org.springframework.web.bind.annotation.RequestParam(required = false)
            @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE)
                    java.time.LocalDate startFrom,
            @org.springframework.web.bind.annotation.RequestParam(required = false)
            @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE)
                    java.time.LocalDate startTo) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation campaigns retrieved successfully",
                campaigns.searchCampaigns(name, donationTypeId, status, startFrom, startTo, pageable)));
    }

    @GetMapping("/active")
    public ResponseEntity<ApiResponse<List<DonationCampaignResponse>>> listActive() {
        return ResponseEntity.ok(new ApiResponse<>(true, "Active donation campaigns retrieved successfully", campaigns.listActive()));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<DonationCampaignResponse>> update(@PathVariable Integer id,
                                                                       @Valid @RequestBody DonationCampaignRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation campaign updated successfully", campaigns.update(id, request)));
    }

    @PostMapping("/{id}/open")
    public ResponseEntity<ApiResponse<DonationCampaignResponse>> open(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation campaign opened successfully", campaigns.open(id)));
    }

    @PostMapping("/{id}/close")
    public ResponseEntity<ApiResponse<DonationCampaignResponse>> close(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation campaign closed successfully", campaigns.close(id)));
    }

    @PostMapping("/{id}/cancel-draft")
    public ResponseEntity<ApiResponse<DonationCampaignResponse>> cancelDraft(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation campaign draft cancelled successfully", campaigns.cancelDraft(id)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Integer id) {
        campaigns.delete(id);
        return ResponseEntity.ok(new ApiResponse<>(true, "Donation campaign deleted successfully", null));
    }
}
