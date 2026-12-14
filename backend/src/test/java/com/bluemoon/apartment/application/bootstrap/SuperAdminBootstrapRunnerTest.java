package com.bluemoon.apartment.application.bootstrap;

import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Bootstrap root: tạo đúng một SUPER_ADMIN khi DB chưa có root và đủ env hợp lệ. Khi chưa có
 * root mà env bootstrap đặt thiếu/sai/chưa đạt chính sách mật khẩu thì khởi động phải dừng
 * ngay với thông báo rõ (fail-fast như JWT_SECRET), không bỏ qua lặng. Đã có root thì luôn
 * bỏ qua trước mọi kiểm tra env bootstrap.
 */
class SuperAdminBootstrapRunnerTest {

    private AppUserRepository users;
    private PasswordEncoder passwordEncoder;
    private SuperAdminBootstrapRunner runner;

    @BeforeEach
    void setUp() {
        users = mock(AppUserRepository.class);
        passwordEncoder = new BCryptPasswordEncoder();
        runner = new SuperAdminBootstrapRunner(users, passwordEncoder);
        ReflectionTestUtils.setField(runner, "bootstrapUsername", "Root.Admin");
        ReflectionTestUtils.setField(runner, "bootstrapPassword", "bootstrap-secret-123");
        ReflectionTestUtils.setField(runner, "bootstrapEmail", "Root@Example.com");
        when(users.existsByRole(UserRole.SUPER_ADMIN)).thenReturn(false);
        when(users.existsByUsername("root.admin")).thenReturn(false);
        when(users.existsByEmail("root@example.com")).thenReturn(false);
    }

    @Test
    void createsSuperAdminWithHashedPasswordAndForcedChangeWhenNoneExists() {
        runner.run(null);

        ArgumentCaptor<AppUser> saved = ArgumentCaptor.forClass(AppUser.class);
        verify(users).save(saved.capture());
        AppUser root = saved.getValue();
        assertEquals("root.admin", root.getUsername());
        assertEquals("root@example.com", root.getEmail());
        assertEquals(Set.of(UserRole.SUPER_ADMIN), root.getRoles());
        assertEquals(AccountStatus.ACTIVE, root.getStatus());
        assertTrue(root.getMustChangePassword());
        assertNotEquals("bootstrap-secret-123", root.getPassword());
        assertTrue(passwordEncoder.matches("bootstrap-secret-123", root.getPassword()));
    }

    @Test
    void skipsWhenSuperAdminAlreadyExistsEvenWithBrokenEnv() {
        when(users.existsByRole(UserRole.SUPER_ADMIN)).thenReturn(true);
        ReflectionTestUtils.setField(runner, "bootstrapPassword", "x");

        runner.run(null);

        verify(users, never()).save(any());
    }

    @Test
    void noEnvAtAllSkipsWithoutCreatingOrThrowing() {
        ReflectionTestUtils.setField(runner, "bootstrapUsername", "");
        ReflectionTestUtils.setField(runner, "bootstrapPassword", "");
        ReflectionTestUtils.setField(runner, "bootstrapEmail", "");

        runner.run(null);

        verify(users, never()).save(any());
    }

    @Test
    void partialEnvFailsFastNamingMissingVars() {
        ReflectionTestUtils.setField(runner, "bootstrapPassword", "  ");

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> runner.run(null));

        assertTrue(ex.getMessage().contains("BOOTSTRAP_ADMIN_PASSWORD"), ex.getMessage());
        verify(users, never()).save(any());
    }

    @Test
    void invalidUsernameFailsFastNamingTheVariable() {
        ReflectionTestUtils.setField(runner, "bootstrapUsername", "bad name!");

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> runner.run(null));

        assertTrue(ex.getMessage().contains("BOOTSTRAP_ADMIN_USERNAME"), ex.getMessage());
        verify(users, never()).save(any());
    }

    @Test
    void invalidEmailFailsFastNamingTheVariable() {
        ReflectionTestUtils.setField(runner, "bootstrapEmail", "not-an-email");

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> runner.run(null));

        assertTrue(ex.getMessage().contains("BOOTSTRAP_ADMIN_EMAIL"), ex.getMessage());
        verify(users, never()).save(any());
    }

    @Test
    void weakBootstrapPasswordFailsFastNamingTheVariable() {
        ReflectionTestUtils.setField(runner, "bootstrapPassword", "abc123");

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> runner.run(null));

        assertTrue(ex.getMessage().contains("BOOTSTRAP_ADMIN_PASSWORD"), ex.getMessage());
        verify(users, never()).save(any());
    }

    @Test
    void takenUsernameFailsFastNamingTheVariable() {
        when(users.existsByUsername("root.admin")).thenReturn(true);

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> runner.run(null));

        assertTrue(ex.getMessage().contains("BOOTSTRAP_ADMIN_USERNAME"), ex.getMessage());
        verify(users, never()).save(any());
    }
}
