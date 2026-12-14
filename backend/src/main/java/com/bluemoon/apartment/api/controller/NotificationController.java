package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.SendNotificationRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.NotificationResponse;
import com.bluemoon.apartment.application.service.NotificationService;
import com.bluemoon.apartment.domain.vocabulary.NotificationAudience;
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

/** SRS NV06/UC051-053: Ban quản trị gửi/thu hồi/tra cứu mọi thông báo; cư dân xem thông báo của mình. */
@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {
    private final NotificationService notifications;

    public NotificationController(NotificationService notifications) {
        this.notifications = notifications;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<NotificationResponse>> send(
            @Valid @RequestBody SendNotificationRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(notifications.send(request)));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<List<NotificationResponse>>> listForAdmin(
            @RequestParam(required = false) NotificationAudience audience,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) String title,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to,
            @RequestParam(required = false) Integer householdId) {
        return ResponseEntity.ok(ApiResponse.ok(
                notifications.listForAdmin(audience, active, title, from, to, householdId)));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<NotificationResponse>> getForAdmin(@PathVariable Integer id) {
        return ResponseEntity.ok(ApiResponse.ok(notifications.getForAdmin(id)));
    }

    @PostMapping("/{id}/retract")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<NotificationResponse>> retract(@PathVariable Integer id) {
        return ResponseEntity.ok(ApiResponse.ok(notifications.retract(id)));
    }

    @GetMapping("/my")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<List<NotificationResponse>>> listForResident(
            @RequestParam(required = false) String title,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to) {
        return ResponseEntity.ok(ApiResponse.ok(notifications.listForResident(title, from, to)));
    }

    @GetMapping("/my/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<NotificationResponse>> getForResident(@PathVariable Integer id) {
        return ResponseEntity.ok(ApiResponse.ok(notifications.getForResident(id)));
    }
}
