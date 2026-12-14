package com.bluemoon.apartment.application.auth;

import com.bluemoon.apartment.api.request.ForgotPasswordRequest;
import com.bluemoon.apartment.api.request.LoginRequest;
import com.bluemoon.apartment.api.request.RegisterRequest;
import com.bluemoon.apartment.api.request.ResetPasswordRequest;
import com.bluemoon.apartment.application.mail.MailGateway;
import com.bluemoon.apartment.application.service.ResidencyService;
import com.bluemoon.apartment.common.error.DuplicateDataException;
import com.bluemoon.apartment.common.error.UnauthenticatedException;
import com.bluemoon.apartment.common.security.TokenProvider;
import com.bluemoon.apartment.common.security.SessionService;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AuthServiceTest {
    private static final String SECRET =
            "test-only-signing-key-that-is-deliberately-long-enough-for-hs512-0123456789";

    private AppUserRepository users;
    private MailGateway mail;
    private BCryptPasswordEncoder encoder;
    private TokenProvider tokens;
    private AuthService auth;
    private ResidencyService residency;

    @BeforeEach
    void setUp() {
        users = mock(AppUserRepository.class);
        mail = mock(MailGateway.class);
        encoder = new BCryptPasswordEncoder();
        tokens = new TokenProvider(SECRET, 3_600_000);
        residency = mock(ResidencyService.class);
        when(residency.isResiding(org.mockito.ArgumentMatchers.anyInt())).thenReturn(true);
        auth = new AuthService(users, encoder, tokens, mail, residency);
    }

    private AppUser existingUser() {
        return AppUser.builder()
                .id("u1").username("alice").password(encoder.encode("correct-horse"))
                .email("alice@example.com").name("Alice").roles(Set.of(UserRole.USER))
                .build();
    }

    @Test
    void registerHashesPasswordAssignsUserRoleAndIssuesToken() {
        when(users.findByUsername("alice")).thenReturn(Optional.empty());
        when(users.findByEmail("alice@example.com")).thenReturn(Optional.empty());

        var response = auth.register(new RegisterRequest(
                "alice", "correct-horse-12345", "alice@example.com", "Alice", Set.of(UserRole.ADMIN),
                "0901234567", 1990, "101"));

        // UC021: chờ kích hoạt, không mở phiên
        assertEquals("Registration submitted; account awaits activation", response.message());
        assertNull(response.token());

        ArgumentCaptor<AppUser> saved = ArgumentCaptor.forClass(AppUser.class);
        verify(users).save(saved.capture());
        AppUser user = saved.getValue();
        assertNotEquals("correct-horse-12345", user.getPassword());
        assertTrue(encoder.matches("correct-horse-12345", user.getPassword()));
        assertEquals(com.bluemoon.apartment.domain.vocabulary.AccountStatus.PENDING_ACTIVATION, user.getStatus());
        assertEquals(com.bluemoon.apartment.domain.vocabulary.AccountSource.SELF_REGISTERED, user.getSource());
        assertEquals(Set.of(UserRole.USER), user.getRoles());
        assertNull(user.getResetCode());
        assertNotNull(user.getId());
    }

    @Test
    void registerNeverPromotesSpecialOrRequestedRoles() {
        when(users.findByUsername("boss.test")).thenReturn(Optional.empty());
        when(users.findByEmail("a@b.c")).thenReturn(Optional.empty());

        auth.register(new RegisterRequest("boss.test", "correct-horse-12345", "a@b.c", "A",
                Set.of(UserRole.SUPER_ADMIN), "0901234567", 1990, "101"));

        ArgumentCaptor<AppUser> saved = ArgumentCaptor.forClass(AppUser.class);
        verify(users).save(saved.capture());
        assertEquals(Set.of(UserRole.USER), saved.getValue().getRoles());
    }

    @Test
    void registerRejectsTakenUsernameAndEmail() {
        when(users.findByUsername("alice")).thenReturn(Optional.of(existingUser()));
        DuplicateDataException byName = assertThrows(DuplicateDataException.class,
                () -> auth.register(new RegisterRequest("alice", "x-password", "other@example.com", "A", null,
                        "0901234567", 1990, "101")));
        assertEquals("Username is already taken", byName.getMessage());

        // UC022: email liên lạc được trùng giữa các tài khoản nên không chặn trùng email khi đăng ký.
        when(users.findByUsername("bobby")).thenReturn(Optional.empty());
        when(users.findByEmail("alice@example.com")).thenReturn(Optional.of(existingUser()));
        var response = auth.register(new RegisterRequest("bobby", "correct-horse-12345",
                "alice@example.com", "B", null, "0901234567", 1990, "101"));
        assertEquals("Registration submitted; account awaits activation", response.message());
    }

    @Test
    void loginSucceedsAndStampsLastLogin() {
        AppUser user = existingUser();
        when(users.findByUsername("alice")).thenReturn(Optional.of(user));

        var response = auth.login(new LoginRequest("alice", "correct-horse"));

        assertEquals("User logged in successfully", response.message());
        assertEquals("alice", tokens.subjectOf(response.token()));
        assertNotNull(user.getLastLoginAt());
        verify(users).save(user);
    }

    @Test
    void loginOpensADeviceSessionAndPutsItsIdInTheToken() {
        AppUser user = existingUser();
        when(users.findByUsername("alice")).thenReturn(Optional.of(user));
        SessionService sessions = mock(SessionService.class);
        when(sessions.open(org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.any())).thenReturn("session-a");
        AuthService sessionAware = new AuthService(users, encoder, tokens, mail, residency, sessions);

        var response = sessionAware.login(new LoginRequest("alice", "correct-horse"));

        assertEquals("session-a", tokens.sessionIdOf(response.token()));
        verify(sessions).open(org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.any());
    }

    @Test
    void loginFailsIdenticallyForUnknownUserAndWrongPassword() {
        when(users.findByUsername("alice")).thenReturn(Optional.of(existingUser()));
        when(users.findByUsername("ghost")).thenReturn(Optional.empty());

        var wrongPassword = assertThrows(UnauthenticatedException.class,
                () -> auth.login(new LoginRequest("alice", "wrong-password")));
        var unknownUser = assertThrows(UnauthenticatedException.class,
                () -> auth.login(new LoginRequest("ghost", "correct-horse")));

        assertEquals("Invalid username or password", wrongPassword.getMessage());
        assertEquals(wrongPassword.getMessage(), unknownUser.getMessage());
    }

    @Test
    void forgotPasswordStoresCodeAndMailsIt() {
        AppUser user = existingUser();
        when(users.findByUsername("alice")).thenReturn(Optional.of(user));

        var response = auth.forgotPassword(new ForgotPasswordRequest("alice@example.com", "alice"));

        assertEquals("Reset code sent to your email", response.message());
        assertNull(response.token());
        assertNotNull(user.getResetCode());
        assertEquals(64, user.getResetCode().length());

        ArgumentCaptor<String> body = ArgumentCaptor.forClass(String.class);
        verify(mail).send(org.mockito.ArgumentMatchers.eq("alice@example.com"),
                org.mockito.ArgumentMatchers.eq("Reset your password"), body.capture(),
                org.mockito.ArgumentMatchers.eq(false));
        assertTrue(body.getValue().contains("reset code is:"));
        assertTrue(!body.getValue().contains(user.getResetCode()));
    }

    @Test
    void forgotPasswordFailsIdenticallyAndSendsNothing() {
        when(users.findByUsername("alice")).thenReturn(Optional.of(existingUser()));
        when(users.findByUsername("ghost")).thenReturn(Optional.empty());

        var mismatch = assertThrows(UnauthenticatedException.class,
                () -> auth.forgotPassword(new ForgotPasswordRequest("other@example.com", "alice")));
        var unknown = assertThrows(UnauthenticatedException.class,
                () -> auth.forgotPassword(new ForgotPasswordRequest("alice@example.com", "ghost")));

        assertEquals("Username or email is invalid", mismatch.getMessage());
        assertEquals(mismatch.getMessage(), unknown.getMessage());
        verify(mail, never()).send(org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyBoolean());
    }

    @Test
    void resetPasswordConsumesCodeAndHashesNewPassword() {
        AppUser user = existingUser();
        user.setResetCode(AuthService.hashResetCode("CODE1234"));
        when(users.findByUsername("alice")).thenReturn(Optional.of(user));

        var response = auth.resetPassword(new ResetPasswordRequest("alice", "CODE1234", "brand-new-password"));

        assertEquals("Password has been reset successfully", response.message());
        assertNull(response.token());
        assertNull(user.getResetCode());
        assertTrue(encoder.matches("brand-new-password", user.getPassword()));
    }

    @Test
    void resetPasswordRejectsWrongOrMissingCode() {
        AppUser user = existingUser();
        user.setResetCode(AuthService.hashResetCode("CODE1234"));
        when(users.findByUsername("alice")).thenReturn(Optional.of(user));

        var wrongCode = assertThrows(UnauthenticatedException.class,
                () -> auth.resetPassword(new ResetPasswordRequest("alice", "WRONG", "brand-new-password")));
        assertEquals("Invalid or expired code", wrongCode.getMessage());

        user.setResetCode(null);
        var noCode = assertThrows(UnauthenticatedException.class,
                () -> auth.resetPassword(new ResetPasswordRequest("alice", "CODE1234", "brand-new-password")));
        assertEquals("Invalid or expired code", noCode.getMessage());
    }

    @Test
    void validateTokenDelegatesToProvider() {
        String token = tokens.createToken("alice", Set.of(UserRole.USER));

        assertTrue(auth.validateToken(token));
        assertTrue(!auth.validateToken("garbage"));
    }
}
