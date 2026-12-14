package com.bluemoon.apartment.common.security;

import com.bluemoon.apartment.domain.vocabulary.UserRole;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Collections;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Issues and reads HS512 tokens carrying the username subject and a roles claim. */
@Component
public class TokenProvider {
    private final SecretKey signingKey;
    private final long expirationMs;

    public TokenProvider(@Value("${app.jwt.signer-key}") String signerKey,
                         @Value("${app.jwt.expiration-ms:86400000}") long expirationMs) {
        if (signerKey == null || signerKey.isBlank()) {
            throw new IllegalStateException(
                    "JWT signing key is not configured: set JWT_SECRET (app.jwt.signer-key)");
        }
        // HS512 (jjwt Jwts.SIG.HS512) đòi khoá >= 512 bit = 64 byte: secret ngắn hơn sẽ qua được
        // khâu khởi tạo nhưng vỡ ở lần ký token đầu tiên (đăng nhập 500) trong khi healthcheck
        // cổng vẫn xanh. Chặn ngay từ khởi động với thông báo rõ nguyên nhân.
        int keyBytes = signerKey.getBytes(StandardCharsets.UTF_8).length;
        if (keyBytes < 64) {
            throw new IllegalStateException(
                    "JWT_SECRET must be at least 64 characters for HS512 signing (configured length: "
                            + keyBytes + " bytes); generate one with: openssl rand -hex 40");
        }
        this.signingKey = Keys.hmacShaKeyFor(signerKey.getBytes(StandardCharsets.UTF_8));
        this.expirationMs = expirationMs;
    }

    public String createToken(String username, Set<UserRole> roles) {
        return createToken(username, roles, 0, false);
    }

    /** Token gắn phiên bản thu hồi và loại phiên (đầy đủ/hạn chế phải đổi mật khẩu, BR-NV02-09). */
    public String createToken(String username, Set<UserRole> roles, int tokenVersion, boolean restricted) {
        return createToken(username, roles, tokenVersion, restricted, null);
    }

    public String createToken(String username, Set<UserRole> roles, int tokenVersion,
                              boolean restricted, String sessionId) {
        Instant now = Instant.now();
        Set<String> roleNames = new HashSet<>();
        if (roles != null) {
            for (UserRole role : roles) {
                roleNames.add(role.name());
            }
        }
        var builder = Jwts.builder()
                .subject(username)
                .claim("roles", roleNames)
                .claim("ver", tokenVersion)
                .claim("restricted", restricted)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusMillis(expirationMs)));
        if (sessionId != null) {
            builder.claim("sid", sessionId);
        }
        return builder.signWith(signingKey, Jwts.SIG.HS512).compact();
    }

    public String sessionIdOf(String token) {
        Object sid = parseClaims(token).get("sid");
        return sid instanceof String value ? value : null;
    }

    public int versionOf(String token) {
        Object ver = parseClaims(token).get("ver");
        return ver instanceof Number n ? n.intValue() : 0;
    }

    public boolean isRestricted(String token) {
        return Boolean.TRUE.equals(parseClaims(token).get("restricted", Boolean.class));
    }

    public String subjectOf(String token) {
        return parseClaims(token).getSubject();
    }

    /** Roles recorded at issuance; unknown role names in the claim are ignored. */
    public Set<UserRole> rolesOf(String token) {
        List<?> raw = parseClaims(token).get("roles", List.class);
        if (raw == null) {
            return Collections.emptySet();
        }
        Set<UserRole> roles = new HashSet<>();
        for (Object entry : raw) {
            if (entry instanceof String name) {
                try {
                    roles.add(UserRole.valueOf(name));
                } catch (IllegalArgumentException ignored) {
                    // Unknown role name in claim: skip it rather than fail the request.
                }
            }
        }
        return roles;
    }

    public boolean isValid(String token) {
        try {
            Claims claims = parseClaims(token);
            Date expiry = claims.getExpiration();
            return expiry != null && expiry.after(Date.from(Instant.now()));
        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }

    private Claims parseClaims(String token) {
        return Jwts.parser()
                .verifyWith(signingKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }
}
