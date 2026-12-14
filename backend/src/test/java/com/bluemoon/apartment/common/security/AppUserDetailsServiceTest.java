package com.bluemoon.apartment.common.security;

import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.userdetails.UsernameNotFoundException;

import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AppUserDetailsServiceTest {

    @Test
    void mapsRolesToPrefixedAuthorities() {
        AppUserRepository repository = mock(AppUserRepository.class);
        when(repository.findByUsername("alice")).thenReturn(Optional.of(AppUser.builder()
                .id("u1").username("alice").password("bcrypted").email("a@b.c").name("Alice")
                .roles(Set.of(UserRole.ADMIN, UserRole.SUPER_ADMIN)).build()));

        var details = new AppUserDetailsService(repository).loadUserByUsername("alice");

        assertEquals("alice", details.getUsername());
        assertEquals("bcrypted", details.getPassword());
        assertTrue(details.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN")));
        assertTrue(details.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_SUPER_ADMIN")));
    }

    @Test
    void unknownUsernameThrowsWithUsername() {
        AppUserRepository repository = mock(AppUserRepository.class);
        when(repository.findByUsername("ghost")).thenReturn(Optional.empty());

        UsernameNotFoundException ex = assertThrows(UsernameNotFoundException.class,
                () -> new AppUserDetailsService(repository).loadUserByUsername("ghost"));
        assertTrue(ex.getMessage().contains("ghost"));
    }

    @Test
    void legacyUserWithoutRolesGetsNoAuthorities() {
        AppUserRepository repository = mock(AppUserRepository.class);
        when(repository.findByUsername("legacy")).thenReturn(Optional.of(AppUser.builder()
                .id("u9").username("legacy").password("x").email("l@b.c").name("Legacy")
                .roles(null).build()));

        var details = new AppUserDetailsService(repository).loadUserByUsername("legacy");

        assertTrue(details.getAuthorities().isEmpty());
    }
}
