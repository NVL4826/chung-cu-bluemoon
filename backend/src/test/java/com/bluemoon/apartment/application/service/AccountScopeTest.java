package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** UC040/UC042/UC043: phạm vi dữ liệu theo hộ của tài khoản cư dân, BQT xem mọi hộ. */
class AccountScopeTest {

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    private AccountScope scope(String username, Integer householdId, boolean residing) {
        Household household = Household.builder().id(householdId).build();
        Resident resident = Resident.builder().id(7).household(household).build();
        AppUser account = AppUser.builder().username(username).resident(resident).build();
        AppUserRepository users = mock(AppUserRepository.class);
        when(users.findByUsername(username)).thenReturn(Optional.of(account));
        ResidencyService residency = mock(ResidencyService.class);
        when(residency.isResiding(any())).thenReturn(residing);
        return new AccountScope(users, residency);
    }

    private void login(String username, String... roles) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                username, "n/a", List.of(roles).stream().map(SimpleGrantedAuthority::new).toList()));
    }

    @Test
    void residentCanOnlyReachOwnHousehold() {
        AccountScope scope = scope("resident1", 1, true);
        login("resident1", "ROLE_RESIDENT");
        assertFalse(scope.isAdmin());
        assertEquals(1, scope.requireHousehold().getId());
        scope.requireHouseholdAccess(1);
        assertEquals("Resource does not belong to your household",
                assertThrows(InvalidRequestException.class, () -> scope.requireHouseholdAccess(2)).getMessage());
    }

    @Test
    void adminReachesEveryHouseholdWithoutResidentProfile() {
        AccountScope scope = scope("admin", 1, true);
        login("admin", "ROLE_ADMIN");
        assertTrue(scope.isAdmin());
        scope.requireHouseholdAccess(99);
    }

    @Test
    void endedResidencyAndMissingLoginAreRejected() {
        AccountScope ended = scope("resident2", 2, false);
        login("resident2", "ROLE_RESIDENT");
        assertEquals("Residency of this household has ended",
                assertThrows(InvalidRequestException.class, ended::requireHousehold).getMessage());

        SecurityContextHolder.clearContext();
        assertEquals("Resident account is required for this action",
                assertThrows(InvalidRequestException.class, ended::requireHousehold).getMessage());
    }
}
