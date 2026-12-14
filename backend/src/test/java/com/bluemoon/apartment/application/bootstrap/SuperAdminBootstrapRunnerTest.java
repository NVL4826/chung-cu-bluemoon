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
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Bootstrap root: tạo đúng một SUPER_ADMIN khi DB chưa có root và đủ env; còn lại bỏ qua. */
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
    }

    @Test
    void createsSuperAdminWithHashedPasswordAndForcedChangeWhenNoneExists() {
        when(users.existsByRole(UserRole.SUPER_ADMIN)).thenReturn(false);
        when(users.existsByUsername("root.admin")).thenReturn(false);
        when(users.existsByEmail("root@example.com")).thenReturn(false);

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
    void skipsWhenSuperAdminAlreadyExists() {
        when(users.existsByRole(UserRole.SUPER_ADMIN)).thenReturn(true);

        runner.run(null);

        verify(users, never()).save(any());
    }

    @Test
    void skipsWhenEnvIncomplete() {
        when(users.existsByRole(UserRole.SUPER_ADMIN)).thenReturn(false);
        ReflectionTestUtils.setField(runner, "bootstrapPassword", "  ");

        runner.run(null);

        verify(users, never()).save(any());
    }

    @Test
    void skipsWhenUsernameOrEmailTakenOrMalformed() {
        when(users.existsByRole(UserRole.SUPER_ADMIN)).thenReturn(false);
        when(users.existsByUsername("root.admin")).thenReturn(true);

        runner.run(null);

        verify(users, never()).save(any());

        users = mock(AppUserRepository.class);
        when(users.existsByRole(UserRole.SUPER_ADMIN)).thenReturn(false);
        runner = new SuperAdminBootstrapRunner(users, passwordEncoder);
        ReflectionTestUtils.setField(runner, "bootstrapUsername", "bad name!");
        ReflectionTestUtils.setField(runner, "bootstrapPassword", "bootstrap-secret-123");
        ReflectionTestUtils.setField(runner, "bootstrapEmail", "root@example.com");

        runner.run(null);

        verify(users, never()).save(any());
    }
}
