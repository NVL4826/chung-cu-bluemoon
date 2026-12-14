package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.CreateComplaintRequest;
import com.bluemoon.apartment.api.request.ProcessComplaintRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.ComplaintResponse;
import com.bluemoon.apartment.application.service.ComplaintService;
import com.bluemoon.apartment.domain.vocabulary.ComplaintStatus;
import com.bluemoon.apartment.domain.vocabulary.ComplaintType;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;

import java.util.List;

/** SRS NV06/UC054-056: cư dân gửi/xem của hộ mình; Ban quản trị tra cứu, tiếp nhận và xử lý. */
@RestController
@RequestMapping("/api/v1/complaints")
public class ComplaintController {
    private final ComplaintService complaints;

    public ComplaintController(ComplaintService complaints) {
        this.complaints = complaints;
    }

    @PostMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<ComplaintResponse>> submit(
            @Valid @RequestBody CreateComplaintRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(complaints.submit(request)));
    }

    @GetMapping("/my")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<List<ComplaintResponse>>> listForResident(
            @RequestParam(required = false) String title,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String status) {
        return ResponseEntity.ok(ApiResponse.ok(complaints.listForResident(title, from, to, type, status)));
    }

    @GetMapping("/my/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<ComplaintResponse>> getForResident(@PathVariable Integer id) {
        return ResponseEntity.ok(ApiResponse.ok(complaints.getForResident(id)));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<List<ComplaintResponse>>> listForAdmin(
            @RequestParam(required = false) ComplaintStatus status,
            @RequestParam(required = false) ComplaintType type,
            @RequestParam(required = false) String title,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to,
            @RequestParam(required = false) String apartmentNumber,
            @RequestParam(required = false) String headName) {
        return ResponseEntity.ok(ApiResponse.ok(
                complaints.listForAdmin(status, type, title, from, to, apartmentNumber, headName)));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<ComplaintResponse>> getForAdmin(@PathVariable Integer id) {
        return ResponseEntity.ok(ApiResponse.ok(complaints.getForAdmin(id)));
    }

    @PostMapping("/{id}/receive")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<ComplaintResponse>> receive(@PathVariable Integer id) {
        return ResponseEntity.ok(ApiResponse.ok(complaints.receive(id)));
    }

    @PostMapping("/{id}/process")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<ComplaintResponse>> process(@PathVariable Integer id,
                                                                  @Valid @RequestBody ProcessComplaintRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(complaints.process(id, request)));
    }
}
