package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.ChangePasswordRequest;
import com.bluemoon.apartment.api.request.ForgotPasswordRequest;
import com.bluemoon.apartment.api.request.LoginRequest;
import com.bluemoon.apartment.api.request.ProfileUpdateRequest;
import com.bluemoon.apartment.api.request.RegisterRequest;
import com.bluemoon.apartment.api.request.ResetPasswordRequest;
import com.bluemoon.apartment.api.response.AuthResponse;
import com.bluemoon.apartment.application.auth.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.security.core.Authentication;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@RequestBody RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@RequestBody LoginRequest request) {
        return ResponseEntity.ok(authService.login(request));
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<AuthResponse> forgotPassword(@RequestBody ForgotPasswordRequest request) {
        return ResponseEntity.ok(authService.forgotPassword(request));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<AuthResponse> resetPassword(@RequestBody ResetPasswordRequest request) {
        return ResponseEntity.ok(authService.resetPassword(request));
    }

    @PostMapping("/change-password")
    public ResponseEntity<AuthResponse> changePassword(Authentication authentication,
                                                       @RequestBody ChangePasswordRequest request) {
        return ResponseEntity.ok(authService.changePassword(authentication.getName(), request));
    }

    /** UC022: tải thông tin hiện tại của chính tài khoản để điền sẵn biểu mẫu (kể cả USER). */
    @GetMapping("/me")
    public ResponseEntity<com.bluemoon.apartment.api.response.UserResponse> me(Authentication authentication) {
        return ResponseEntity.ok(authService.getOwnProfile(authentication.getName()));
    }

    @PostMapping("/profile")
    public ResponseEntity<com.bluemoon.apartment.api.response.UserResponse> updateProfile(
            Authentication authentication, @RequestBody ProfileUpdateRequest request) {
        return ResponseEntity.ok(authService.updateOwnProfile(authentication.getName(), request));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(Authentication authentication, HttpServletRequest request) {
        String bearer = request.getHeader("Authorization");
        String sessionId = null;
        if (bearer != null && bearer.startsWith("Bearer ")) {
            try {
                sessionId = authService.sessionIdOf(bearer.substring("Bearer ".length()).trim());
            } catch (RuntimeException ignored) {
                sessionId = null;
            }
        }
        authService.logout(authentication.getName(), sessionId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/validate")
    public ResponseEntity<Boolean> validateToken(@RequestParam String token) {
        return ResponseEntity.ok(authService.validateToken(token));
    }
}
