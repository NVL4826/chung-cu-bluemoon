package com.bluemoon.apartment.common.security;

import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class BearerTokenFilterTest {
    private static final String SECRET =
            "test-only-signing-key-that-is-deliberately-long-enough-for-hs512-0123456789";

    private final TokenProvider tokens = new TokenProvider(SECRET, 3_600_000);

    private final UserDetailsService users = username -> {
        if ("alice".equals(username)) {
            return User.withUsername("alice").password("hash")
                    .authorities("ROLE_USER").build();
        }
        throw new UsernameNotFoundException("User not found with username: " + username);
    };

    private final BearerTokenFilter filter = new BearerTokenFilter(tokens, users);

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    private MockFilterChain runWithHeader(String header) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/households");
        if (header != null) {
            request.addHeader("Authorization", header);
        }
        MockFilterChain chain = new MockFilterChain();
        filter.doFilter(request, new MockHttpServletResponse(), chain);
        return chain;
    }

    @Test
    void missingHeaderPassesThroughUnauthenticated() throws Exception {
        MockFilterChain chain = runWithHeader(null);

        assertNotNull(chain.getRequest());
        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void validTokenAuthenticatesFromUserDetails() throws Exception {
        String token = tokens.createToken("alice", Set.of(UserRole.USER));

        runWithHeader("Bearer " + token);

        var authentication = SecurityContextHolder.getContext().getAuthentication();
        assertNotNull(authentication);
        assertEquals("alice", authentication.getName());
        assertTrue(authentication.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_USER")));
    }

    @Test
    void garbageTokenPassesThroughUnauthenticatedWithoutThrowing() throws Exception {
        MockFilterChain chain = runWithHeader("Bearer not-a-real-token");

        assertNotNull(chain.getRequest());
        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void tokenForDeletedUserPassesThroughUnauthenticated() throws Exception {
        String token = tokens.createToken("ghost", Set.of(UserRole.USER));

        MockFilterChain chain = runWithHeader("Bearer " + token);

        assertNotNull(chain.getRequest());
        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }
}
