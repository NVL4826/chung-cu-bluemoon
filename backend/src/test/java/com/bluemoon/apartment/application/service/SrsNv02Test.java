package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ActivateAccountRequest;
import com.bluemoon.apartment.api.request.ChangePasswordRequest;
import com.bluemoon.apartment.api.request.CreateResidentAccountRequest;
import com.bluemoon.apartment.application.auth.AuthService;
import com.bluemoon.apartment.application.mail.MailGateway;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.error.UnauthenticatedException;
import com.bluemoon.apartment.common.security.PasswordPolicy;
import com.bluemoon.apartment.common.security.SessionService;
import com.bluemoon.apartment.common.security.TokenProvider;
import com.bluemoon.apartment.common.security.UsernameValidator;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.AccountSource;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.time.LocalDate;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Đối chiếu SRS NV02: BR-NV02-07/08/09, UC016-025 (khóa sai, đổi mật khẩu, kích hoạt, khóa/hủy, đặt lại). */
class SrsNv02Test {
    private static final String SECRET =
            "test-only-signing-key-that-is-deliberately-long-enough-for-hs512-0123456789";
    private static final String GOOD_PASSWORD = "correct-horse-12345";

    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    private AppUser activeUser() {
        return AppUser.builder().id("u1").username("alice").password(encoder.encode(GOOD_PASSWORD))
                .email("alice@example.com").name("Alice").roles(Set.of(UserRole.USER))
                .status(AccountStatus.ACTIVE).build();
    }

    private AuthService authService(AppUserRepository users) {
        return authService(users, null);
    }

    private AuthService authService(AppUserRepository users, SessionService sessions) {
        TokenProvider tokens = new TokenProvider(SECRET, 3_600_000);
        ResidencyService residency = mock(ResidencyService.class);
        when(residency.isResiding(anyInt())).thenReturn(true);
        return new AuthService(users, encoder, tokens, mock(MailGateway.class), residency, sessions);
    }

    // ---------- PasswordPolicy / UsernameValidator (BR-NV02-07) ----------

    @Test
    void passwordPolicyEnforcesLengthCommonAndContext() {
        assertThrows(InvalidRequestException.class, () -> PasswordPolicy.validate("short", "alice", "Alice"));
        assertThrows(InvalidRequestException.class, () -> PasswordPolicy.validate("a".repeat(129), "alice", "Alice"));
        assertThrows(InvalidRequestException.class, () -> PasswordPolicy.validate("passwordpassword", "alice", "Alice"));
        assertThrows(InvalidRequestException.class,
                () -> PasswordPolicy.validate("alice-secret-12345", "alice", "Alice"));
        assertEquals(GOOD_PASSWORD, PasswordPolicy.validate(GOOD_PASSWORD, "alice", "Alice"));
        assertTrue(PasswordPolicy.generate().length() >= 15);
        assertEquals(java.time.Duration.ofSeconds(30), PasswordPolicy.lockoutWait(5));
        assertEquals(java.time.Duration.ofSeconds(3600), PasswordPolicy.lockoutWait(20));
    }

    @Test
    void usernameValidatorFollowsSrsPattern() {
        assertEquals("an.nguyen_1", UsernameValidator.validate(" An.Nguyen_1 "));
        assertThrows(InvalidRequestException.class, () -> UsernameValidator.validate("ab"));
        assertThrows(InvalidRequestException.class, () -> UsernameValidator.validate(".alice2026"));
        assertThrows(InvalidRequestException.class, () -> UsernameValidator.validate("alice..2026"));
        assertThrows(InvalidRequestException.class, () -> UsernameValidator.validate("alice-2026"));
    }

    // ---------- Login lockout (UC016/BR-NV02-07) ----------

    @Test
    void fiveFailedLoginsLockTemporarilyAndThirtyInvalidatePassword() {
        AppUserRepository users = mock(AppUserRepository.class);
        AppUser user = activeUser();
        when(users.findByUsername("alice")).thenReturn(Optional.of(user));
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));
        AuthService auth = authService(users);

        for (int i = 0; i < 5; i++) {
            assertThrows(UnauthenticatedException.class,
                    () -> auth.login(new com.bluemoon.apartment.api.request.LoginRequest("alice", "wrong-password-xx")));
        }
        assertEquals(5, user.getFailedLoginCount());
        assertTrue(user.getLockedUntil() != null && user.getLockedUntil().isAfter(java.time.LocalDateTime.now()));
        // Đang trong thời gian chờ: kể cả mật khẩu đúng cũng bị từ chối tạm thời.
        assertThrows(UnauthenticatedException.class,
                () -> auth.login(new com.bluemoon.apartment.api.request.LoginRequest("alice", GOOD_PASSWORD)));

        user.setLockedUntil(null);
        for (int i = 5; i < 30; i++) {
            AppUser u = user;
            assertThrows(UnauthenticatedException.class,
                    () -> auth.login(new com.bluemoon.apartment.api.request.LoginRequest("alice", "wrong-password-xx")));
            u.setLockedUntil(null); // bỏ qua thời gian chờ trong test vòng lặp đếm
        }
        assertTrue(user.getPasswordInvalidated());
    }

    @Test
    void successfulLoginResetsCountersAndPendingAccountCannotLogin() {
        AppUserRepository users = mock(AppUserRepository.class);
        AppUser user = activeUser();
        user.setFailedLoginCount(3);
        when(users.findByUsername("alice")).thenReturn(Optional.of(user));
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));
        AuthService auth = authService(users);

        var response = auth.login(new com.bluemoon.apartment.api.request.LoginRequest("ALICE", GOOD_PASSWORD));
        assertEquals(0, user.getFailedLoginCount());
        assertTrue(response.token() != null);

        user.setStatus(AccountStatus.PENDING_ACTIVATION);
        var ex = assertThrows(UnauthenticatedException.class,
                () -> auth.login(new com.bluemoon.apartment.api.request.LoginRequest("alice", GOOD_PASSWORD)));
        assertEquals("Account is not activated yet", ex.getMessage());
    }

    // ---------- Change password / wrong current x5 (UC023) ----------

    @Test
    void changePasswordRejectsSamePasswordAndEndsSessionAfterFiveWrongCurrent() {
        AppUserRepository users = mock(AppUserRepository.class);
        AppUser user = activeUser();
        when(users.findByUsername("alice")).thenReturn(Optional.of(user));
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));
        AuthService auth = authService(users);

        assertThrows(InvalidRequestException.class, () -> auth.changePassword("alice",
                new ChangePasswordRequest(GOOD_PASSWORD, GOOD_PASSWORD)));

        int versionBefore = user.getTokenVersion();
        for (int i = 0; i < 5; i++) {
            assertThrows(InvalidRequestException.class, () -> auth.changePassword("alice",
                    new ChangePasswordRequest("not-the-password-1", "brand-new-password-1")));
        }
        assertEquals(versionBefore + 1, user.getTokenVersion());
        assertEquals(0, user.getCurrentPasswordWrongCount());

        var changed = auth.changePassword("alice",
                new ChangePasswordRequest(GOOD_PASSWORD, "brand-new-password-1"));
        assertTrue(changed.token() != null);
        assertFalse(user.getMustChangePassword());
        assertTrue(encoder.matches("brand-new-password-1", user.getPassword()));
    }

    @Test
    void logoutRevokesCurrentDeviceSessionWithoutBumpingTokenVersion() {
        AppUserRepository users = mock(AppUserRepository.class);
        SessionService sessions = mock(SessionService.class);
        AppUser user = activeUser();
        when(users.findByUsername("alice")).thenReturn(Optional.of(user));

        AuthService auth = authService(users, sessions);
        auth.logout("alice", "session-a");

        verify(sessions).revoke("alice", "session-a");
        assertEquals(0, user.getTokenVersion());
    }

    // ---------- UserService flows (UC018/019/020/025) ----------

    private Resident resident(int id, int birthYear, String apartmentNumber) {
        Household household = Household.builder().id(1).householdCode("HH01")
                .apartmentNumber(apartmentNumber).build();
        return Resident.builder().id(id).household(household).fullName("An Nguyen")
                .dateOfBirth(LocalDate.of(birthYear, 1, 1)).build();
    }

    private UserService userService(AppUserRepository users, ResidentRepository residents) {
        ResidencyService residency = mock(ResidencyService.class);
        when(residency.isResiding(anyInt())).thenReturn(true);
        return new UserService(users, encoder, residents, residency);
    }

    @Test
    void adminResetGeneratesPasswordForcesChangeAndRevokesSessions() {
        AppUserRepository users = mock(AppUserRepository.class);
        AppUser user = activeUser();
        user.setFailedLoginCount(9);
        when(users.findByUsername("alice")).thenReturn(Optional.of(user));
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));
        UserService service = userService(users, mock(ResidentRepository.class));

        var reset = service.adminResetPassword("alice");
        assertTrue(reset.temporaryPassword().length() >= 15);
        assertTrue(encoder.matches(reset.temporaryPassword(), user.getPassword()));
        assertTrue(user.getMustChangePassword());
        assertEquals(0, user.getFailedLoginCount());
        assertEquals(1, user.getTokenVersion());
    }

    @Test
    void createResidentAccountRequiresResidingAdultWithoutOtherAccount() {
        AppUserRepository users = mock(AppUserRepository.class);
        ResidentRepository residents = mock(ResidentRepository.class);
        when(residents.findById(5)).thenReturn(Optional.of(resident(5, 1990, "A-101")));
        when(users.existsByResidentIdAndStatusNot(5, AccountStatus.CANCELLED)).thenReturn(false);
        when(users.existsByUsername("an.nguyen")).thenReturn(false);
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));
        UserService service = userService(users, residents);

        var created = service.createResidentAccount(new CreateResidentAccountRequest(5, "an.nguyen"));
        assertEquals(AccountStatus.PENDING_ACTIVATION, created.user().status());
        assertTrue(created.user().mustChangePassword());
        assertTrue(created.temporaryPassword().length() >= 15);

        when(residents.findById(6)).thenReturn(Optional.of(resident(6, 2020, "A-102")));
        assertThrows(InvalidRequestException.class,
                () -> service.createResidentAccount(new CreateResidentAccountRequest(6, "kid.user")));
    }

    @Test
    void activateSelfRegisteredChecksDeclaredDataAndRejectRequiresReason() {
        AppUserRepository users = mock(AppUserRepository.class);
        ResidentRepository residents = mock(ResidentRepository.class);
        AppUser pending = activeUser();
        pending.setStatus(AccountStatus.PENDING_ACTIVATION);
        pending.setSource(AccountSource.SELF_REGISTERED);
        pending.setName("An Nguyen"); // khớp họ tên hồ sơ để chỉ còn lệch năm sinh ở bước đầu
        pending.setDeclaredBirthYear(1991);
        pending.setDeclaredApartmentNumber("A-101");
        when(users.findByUsername("alice")).thenReturn(Optional.of(pending));
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(residents.findById(5)).thenReturn(Optional.of(resident(5, 1990, "A-101")));
        when(users.existsByResidentIdAndStatusNot(5, AccountStatus.CANCELLED)).thenReturn(false);
        UserService service = userService(users, residents);

        // Năm sinh tự khai 1991 != hồ sơ 1990 -> không kích hoạt được
        assertThrows(InvalidRequestException.class, () -> service.activate("alice", new ActivateAccountRequest(5)));

        pending.setDeclaredBirthYear(1990);
        var activated = service.activate("alice", new ActivateAccountRequest(5));
        assertEquals(AccountStatus.ACTIVE, activated.status());
        assertEquals(5, activated.residentId());

        pending.setStatus(AccountStatus.PENDING_ACTIVATION);
        assertThrows(InvalidRequestException.class, () -> service.reject("alice", " "));
        var rejected = service.reject("alice", "wrong person");
        assertEquals(AccountStatus.CANCELLED, rejected.status());
    }

    @Test
    void lockUnlockCancelAreSoftStateChanges() {
        AppUserRepository users = mock(AppUserRepository.class);
        AppUser user = activeUser();
        when(users.findByUsername("alice")).thenReturn(Optional.of(user));
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));
        UserService service = userService(users, mock(ResidentRepository.class));

        service.lock("alice", "suspicious");
        assertEquals(AccountStatus.LOCKED, user.getStatus());
        service.unlock("alice");
        assertEquals(AccountStatus.ACTIVE, user.getStatus());
        service.delete("alice"); // hủy mềm, không xoá bản ghi
        assertEquals(AccountStatus.CANCELLED, user.getStatus());
        assertThrows(InvalidRequestException.class, () -> service.cancel("alice", "again"));
    }
}
