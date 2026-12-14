package com.bluemoon.apartment.common.security;

import com.bluemoon.apartment.domain.vocabulary.UserRole;
import io.jsonwebtoken.Jwts;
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
                .subject("carol")
                .claim("roles", List.of("WIZARD", "USER"))
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(Keys.hmacShaKeyFor(SECRET.getBytes()), Jwts.SIG.HS512)
                .compact();

        assertEquals(Set.of(UserRole.USER), provider.rolesOf(token));
    }

    @Test
    void missingSecretFailsFast() {
        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> new TokenProvider("", 1_000));
        assertTrue(ex.getMessage().contains("JWT_SECRET"));
    }

    @Test
    void secretShorterThan64CharsFailsFastAtStartup() {
        // HS512 đòi khoá >= 512 bit: secret 63 ký tự phải bị từ chối ngay khi tạo provider
        // (thay vì khởi động "healthy" rồi vỡ ở lần đăng nhập đầu tiên).
        String tooShort = "x".repeat(63);
        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> new TokenProvider(tooShort, 1_000));
        assertTrue(ex.getMessage().contains("64"), ex.getMessage());
    }

    @Test
    void secretOfExactly64CharsWorks() {
        TokenProvider provider = new TokenProvider("y".repeat(64), 60_000);
        String token = provider.createToken("alice", Set.of(UserRole.USER));
        assertEquals("alice", provider.subjectOf(token));
    }
}
