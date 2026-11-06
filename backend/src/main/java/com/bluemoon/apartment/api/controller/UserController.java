package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.EmailRequest;
import com.bluemoon.apartment.api.request.UserCreateRequest;
import com.bluemoon.apartment.api.request.UserUpdateRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.UserResponse;
import com.bluemoon.apartment.application.mail.MailGateway;
import com.bluemoon.apartment.application.service.UserService;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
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
public class UserController {
    private final UserService users;
    private final MailGateway mail;

    public UserController(UserService users, MailGateway mail) {
        this.users = users;
        this.mail = mail;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Page<UserResponse>>> listAll(Pageable pageable) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Users retrieved successfully", users.listAll(pageable)));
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
                                                            @RequestBody UserUpdateRequest request) {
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
    public ResponseEntity<ApiResponse<UserResponse>> create(@RequestBody UserCreateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "User created successfully", users.create(request)));
    }
}
