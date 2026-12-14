package com.bluemoon.apartment.common.security;

import com.bluemoon.apartment.domain.entity.UserSession;
import com.bluemoon.apartment.domain.repository.UserSessionRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SessionServiceTest {
    private final UserSessionRepository repo = mock(UserSessionRepository.class);
    private final SessionService service = new SessionService(repo);

    private UserSession session(String id, LocalDateTime openedAt, LocalDateTime lastSeenAt) {
        return UserSession.builder().id(id).username("alice")
                .openedAt(openedAt).lastSeenAt(lastSeenAt).build();
    }

    @Test
    void openPersistsAnActiveSessionAndReturnsItsId() {
        when(repo.save(any())).thenAnswer(inv -> inv.getArgument(0));

        String id = service.open("alice");

        assertNotNull(id);
        ArgumentCaptor<UserSession> saved = ArgumentCaptor.forClass(UserSession.class);
        verify(repo).save(saved.capture());
        assertEquals("alice", saved.getValue().getUsername());
        assertNotNull(saved.getValue().getOpenedAt());
        assertNotNull(saved.getValue().getLastSeenAt());
        assertNull(saved.getValue().getRevokedAt());
    }

    @Test
    void isValidAcceptsFreshSessionAndRejectsRevokedExpiredOrForeignSession() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 14, 10, 0);
        when(repo.findByIdAndUsername("fresh", "alice"))
                .thenReturn(Optional.of(session("fresh", now.minusHours(1), now.minusMinutes(5))));
        assertTrue(service.isValid("fresh", "alice", now));

        UserSession revoked = session("revoked", now.minusMinutes(5), now.minusMinutes(1));
        revoked.setRevokedAt(now.minusMinutes(2));
        when(repo.findByIdAndUsername("revoked", "alice")).thenReturn(Optional.of(revoked));
        assertFalse(service.isValid("revoked", "alice", now));

        when(repo.findByIdAndUsername("idle", "alice"))
                .thenReturn(Optional.of(session("idle", now.minusHours(1), now.minusMinutes(31))));
        assertFalse(service.isValid("idle", "alice", now));

        when(repo.findByIdAndUsername("old", "alice"))
                .thenReturn(Optional.of(session("old", now.minusHours(12).minusSeconds(1), now.minusMinutes(5))));
        assertFalse(service.isValid("old", "alice", now));

        when(repo.findByIdAndUsername("fresh", "bob")).thenReturn(Optional.empty());
        assertFalse(service.isValid("fresh", "bob", now));
    }

    @Test
    void revokeEndsOnlyGivenSessionAndRevokeAllEndsEveryActiveSession() {
        UserSession current = session("session-a", LocalDateTime.now(),
                LocalDateTime.now());
        when(repo.findByIdAndUsername("session-a", "alice")).thenReturn(Optional.of(current));

        service.revoke("alice", "session-a");
        assertNotNull(current.getRevokedAt());
        verify(repo).save(current);

        UserSession first = session("s1", LocalDateTime.now(), LocalDateTime.now());
        UserSession second = session("s2", LocalDateTime.now(), LocalDateTime.now());
        when(repo.findAllByUsernameAndRevokedAtIsNull("alice")).thenReturn(List.of(first, second));

        service.revokeAll("alice");
        assertNotNull(first.getRevokedAt());
        assertNotNull(second.getRevokedAt());
        verify(repo).save(first);
        verify(repo).save(second);
    }

    @Test
    void touchRefreshesStaleSessionButNotRecentOrRevokedOne() {
        LocalDateTime stale = LocalDateTime.now().minusMinutes(5);
        UserSession session = session("session-a", stale, stale);
        when(repo.findByIdAndUsername("session-a", "alice")).thenReturn(Optional.of(session));

        service.touch("session-a", "alice");
        assertTrue(session.getLastSeenAt().isAfter(stale));
        verify(repo).save(session);

        LocalDateTime recent = LocalDateTime.now();
        UserSession fresh = session("session-b", recent, recent);
        when(repo.findByIdAndUsername("session-b", "alice")).thenReturn(Optional.of(fresh));
        service.touch("session-b", "alice");
        assertEquals(recent, fresh.getLastSeenAt());
        verify(repo, never()).save(fresh);

        UserSession revoked = session("session-c", stale, stale);
        revoked.setRevokedAt(LocalDateTime.now());
        when(repo.findByIdAndUsername("session-c", "alice")).thenReturn(Optional.of(revoked));
        service.touch("session-c", "alice");
        assertEquals(stale, revoked.getLastSeenAt());
    }
}
