package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.AccountReasonRequest;
import com.bluemoon.apartment.api.request.ActivateAccountRequest;
import com.bluemoon.apartment.api.request.CreateResidentAccountRequest;
import com.bluemoon.apartment.api.request.EmailRequest;
import com.bluemoon.apartment.api.request.UserCreateRequest;
import com.bluemoon.apartment.api.request.UserUpdateRequest;
import com.bluemoon.apartment.api.response.AdminResetResponse;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.ResidentAccountCreatedResponse;
import com.bluemoon.apartment.api.response.UserResponse;
import com.bluemoon.apartment.application.mail.MailGateway;
import com.bluemoon.apartment.application.service.UserService;
import com.bluemoon.apartment.domain.vocabulary.AccountSource;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/v1/users")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class UserController {
    private final UserService users;
    private final MailGateway mail;

    public UserController(UserService users, MailGateway mail) {
        this.users = users;
        this.mail = mail;
    }

    /** UC024: mặc định loại tài khoản đã huỷ; lọc thêm tên đăng nhập/họ tên hồ sơ/số căn hộ gắn. */
    @GetMapping
    public ResponseEntity<ApiResponse<Page<UserResponse>>> listAll(Pageable pageable,
                                                                  @RequestParam(required = false) AccountStatus status,
                                                                  @RequestParam(required = false) AccountSource source,
                                                                  @RequestParam(required = false) String username,
                                                                  @RequestParam(required = false) String residentName,
                                                                  @RequestParam(required = false) String apartmentNumber) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Users retrieved successfully",
                users.listAccounts(status, source, username, residentName, apartmentNumber, pageable)));
    }

    /** UC018: xem trước thông tin hồ sơ trước khi tạo tài khoản cư dân. */
    @GetMapping("/resident-accounts/preview")
    public ResponseEntity<ApiResponse<com.bluemoon.apartment.api.response.ResidentAccountPreviewResponse>> residentAccountPreview(
            @org.springframework.web.bind.annotation.RequestParam Integer residentId) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Resident preview retrieved successfully",
                users.residentAccountPreview(residentId)));
    }

    @PostMapping("/resident-accounts")
    public ResponseEntity<ApiResponse<ResidentAccountCreatedResponse>> createResidentAccount(
            @Valid @RequestBody CreateResidentAccountRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Resident account created successfully",
                        users.createResidentAccount(request)));
    }

    @PostMapping("/{username}/activate")
    public ResponseEntity<ApiResponse<UserResponse>> activate(@PathVariable String username,
                                                              @Valid @RequestBody ActivateAccountRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Account activated successfully",
                users.activate(username, request)));
    }

    @PostMapping("/{username}/reject")
    public ResponseEntity<ApiResponse<UserResponse>> reject(@PathVariable String username,
                                                            @Valid @RequestBody AccountReasonRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Account rejected successfully",
                users.reject(username, request.reason())));
    }

    @PostMapping("/{username}/lock")
    public ResponseEntity<ApiResponse<UserResponse>> lock(@PathVariable String username,
                                                          @Valid @RequestBody AccountReasonRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Account locked successfully",
                users.lock(username, request.reason())));
    }

    @PostMapping("/{username}/unlock")
    public ResponseEntity<ApiResponse<UserResponse>> unlock(@PathVariable String username) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Account unlocked successfully", users.unlock(username)));
    }

    @PostMapping("/{username}/cancel")
    public ResponseEntity<ApiResponse<UserResponse>> cancel(@PathVariable String username,
                                                            @RequestBody(required = false) AccountReasonRequest request) {
        String reason = request == null ? null : request.reason();
        return ResponseEntity.ok(new ApiResponse<>(true, "Account cancelled successfully",
                users.cancel(username, reason)));
    }

    public record AdminResetDirectRequest(Boolean directVerified) {
    }

    @PostMapping("/{username}/reset-password")
    public ResponseEntity<ApiResponse<AdminResetResponse>> resetPassword(@PathVariable String username,
            @RequestBody(required = false) AdminResetDirectRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Password reset successfully",
                users.adminResetPassword(username, request == null ? null : request.directVerified())));
    }

    @GetMapping("/{username}")
    public ResponseEntity<ApiResponse<UserResponse>> getByUsername(@PathVariable String username) {
        return ResponseEntity.ok(new ApiResponse<>(true, "User retrieved successfully", users.getByUsername(username)));
    }

    @PutMapping("/{username}/roles")
    public ResponseEntity<ApiResponse<UserResponse>> updateRoles(@PathVariable String username,
                                                                @RequestBody Set<UserRole> roles) {
        return ResponseEntity.ok(new ApiResponse<>(true, "User roles updated successfully", users.updateRoles(username, roles)));
    }

    @PutMapping("/{username}")
    public ResponseEntity<ApiResponse<UserResponse>> update(@PathVariable String username,
                                                            @Valid @RequestBody UserUpdateRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "User updated successfully", users.update(username, request)));
    }

    @DeleteMapping("/{username}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable String username) {
        users.delete(username);
        return ResponseEntity.ok(new ApiResponse<>(true, "User deleted successfully", null));
    }

    @GetMapping("/search")
    public ResponseEntity<ApiResponse<List<UserResponse>>> search(@RequestParam String keyword) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Search results", users.search(keyword)));
    }

    @PostMapping("/send-email")
    public ResponseEntity<ApiResponse<Void>> sendEmail(@RequestBody EmailRequest request) {
        mail.send(request.to(), request.subject(), request.text(), request.isHtml());
        return ResponseEntity.ok(new ApiResponse<>(true, "Email sent successfully", null));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<UserResponse>> create(@Valid @RequestBody UserCreateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "User created successfully", users.create(request)));
    }
}
