package com.bluemoon.apartment.application.auth;

import com.bluemoon.apartment.api.request.ForgotPasswordRequest;
import com.bluemoon.apartment.api.request.LoginRequest;
import com.bluemoon.apartment.api.request.RegisterRequest;
import com.bluemoon.apartment.api.request.ResetPasswordRequest;
import com.bluemoon.apartment.api.response.AuthResponse;
import com.bluemoon.apartment.application.mail.MailGateway;
import com.bluemoon.apartment.common.error.DuplicateDataException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.error.UnauthenticatedException;
import com.bluemoon.apartment.common.security.TokenProvider;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Set;
import java.util.UUID;

@Service
@Transactional
public class AuthService {
    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final TokenProvider tokens;
    private final MailGateway mail;

    public AuthService(AppUserRepository users, PasswordEncoder passwordEncoder,
                       TokenProvider tokens, MailGateway mail) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.tokens = tokens;
        this.mail = mail;
    }

    public AuthResponse register(RegisterRequest request) {
        requireText(request.username(), "Username is required");
        requireText(request.email(), "Email is required");
        requireText(request.password(), "Password is required");
        requireText(request.name(), "Name is required");

        if (users.findByUsername(request.username()).isPresent()) {
            throw new DuplicateDataException("Username is already taken");
        }
        if (users.findByEmail(request.email()).isPresent()) {
            throw new DuplicateDataException("Email is already taken");
        }

        // Public sign-up never honours roles sent by the client: everyone starts as USER.
        AppUser user = AppUser.builder()
                .id(UUID.randomUUID().toString())
                .username(request.username())
                .password(passwordEncoder.encode(request.password()))
                .email(request.email())
                .name(request.name())
                .resetCode(null)
                .roles(Set.of(UserRole.USER))
                .build();
        users.save(user);

        String token = tokens.createToken(user.getUsername(), user.getRoles());
        return new AuthResponse("User registered successfully", token);
    }

    public AuthResponse login(LoginRequest request) {
        if (isBlank(request.username()) || isBlank(request.password())) {
            throw new UnauthenticatedException("Invalid username or password");
        }
        AppUser user = users.findByUsername(request.username())
                .orElseThrow(() -> new UnauthenticatedException("Invalid username or password"));

        if (!passwordEncoder.matches(request.password(), user.getPassword())) {
            throw new UnauthenticatedException("Invalid username or password");
        }

        user.setLastLoginAt(LocalDateTime.now());
        users.save(user);

        String token = tokens.createToken(user.getUsername(), user.getRoles());
        return new AuthResponse("User logged in successfully", token);
    }

    public AuthResponse forgotPassword(ForgotPasswordRequest request) {
        if (isBlank(request.username()) || isBlank(request.email())) {
            throw new UnauthenticatedException("Username or email is invalid");
        }
        AppUser user = users.findByUsername(request.username())
                .filter(u -> u.getEmail() != null && u.getEmail().equals(request.email()))
                .orElseThrow(() -> new UnauthenticatedException("Username or email is invalid"));

        String resetCode = UUID.randomUUID().toString().substring(0, 8);
        user.setResetCode(resetCode);
        users.save(user);

        String body = String.format(
                "Hello %s,\n\nYour reset code is: %s\n\nUse this code to reset your password.",
                user.getUsername(), resetCode);
        mail.send(user.getEmail(), "Reset your password", body, false);

        return new AuthResponse("Reset code sent to your email", null);
    }

    public AuthResponse resetPassword(ResetPasswordRequest request) {
        if (isBlank(request.username())) {
            throw new UnauthenticatedException("Invalid username");
        }
        AppUser user = users.findByUsername(request.username())
                .orElseThrow(() -> new UnauthenticatedException("Invalid username"));

        if (user.getResetCode() == null || !user.getResetCode().equals(request.code())) {
            throw new UnauthenticatedException("Invalid or expired code");
        }
        requireText(request.newPassword(), "New password is required");

        user.setPassword(passwordEncoder.encode(request.newPassword()));
        user.setResetCode(null);
        users.save(user);

        return new AuthResponse("Password has been reset successfully", null);
    }

    @Transactional(readOnly = true)
    public boolean validateToken(String token) {
        return tokens.isValid(token);
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static void requireText(String value, String message) {
        if (isBlank(value)) {
            throw new InvalidRequestException(message);
        }
    }
}
