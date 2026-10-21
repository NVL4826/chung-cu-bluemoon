package com.bluemoon.apartment.common.security;

import com.bluemoon.apartment.domain.vocabulary.UserRole;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;

import java.util.Date;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TokenProviderTest {
    private static final String SECRET =
            "test-only-signing-key-that-is-deliberately-long-enough-for-hs512-0123456789";

    private final TokenProvider provider = new TokenProvider(SECRET, 3_600_000);

    @Test
    void roundTripsSubjectAndRoles() {
        String token = provider.createToken("alice", Set.of(UserRole.USER, UserRole.ADMIN));

        assertEquals("alice", provider.subjectOf(token));
        assertEquals(Set.of(UserRole.USER, UserRole.ADMIN), provider.rolesOf(token));
        assertTrue(provider.isValid(token));
    }

    @Test
    void nullRolesProduceEmptyClaim() {
        String token = provider.createToken("bob", null);

        assertEquals("bob", provider.subjectOf(token));
        assertTrue(provider.rolesOf(token).isEmpty());
        assertTrue(provider.isValid(token));
    }

    @Test
    void expiredTokenIsInvalid() {
        TokenProvider alreadyExpired = new TokenProvider(SECRET, -1_000);
        String token = alreadyExpired.createToken("alice", Set.of(UserRole.USER));

        assertFalse(provider.isValid(token));
    }

    @Test
    void foreignSignedTokenIsInvalid() {
        TokenProvider other = new TokenProvider(SECRET + "-different-signer", 3_600_000);
        String foreign = other.createToken("alice", Set.of(UserRole.USER));

        assertFalse(provider.isValid(foreign));
        assertThrows(Exception.class, () -> provider.subjectOf(foreign));
    }

    @Test
    void unknownRoleNamesAreIgnored() {
        String token = Jwts.builder()
                .setSubject("carol")
                .claim("roles", List.of("WIZARD", "USER"))
                .setIssuedAt(new Date())
                .setExpiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(Keys.hmacShaKeyFor(SECRET.getBytes()), SignatureAlgorithm.HS512)
                .compact();

        assertEquals(Set.of(UserRole.USER), provider.rolesOf(token));
    }

    @Test
    void missingSecretFailsFast() {
        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> new TokenProvider("", 1_000));
        assertTrue(ex.getMessage().contains("JWT_SECRET"));
    }
}
