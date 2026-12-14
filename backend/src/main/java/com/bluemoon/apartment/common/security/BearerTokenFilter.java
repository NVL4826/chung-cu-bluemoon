package com.bluemoon.apartment.common.security;

import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Authenticates requests carrying a valid Bearer token. A missing, malformed,
 * expired token — or a token whose user no longer exists — leaves the request
 * unauthenticated instead of failing it here; authorization decides from there.
 */
@Slf4j
public class BearerTokenFilter extends OncePerRequestFilter {
    private static final String PREFIX = "Bearer ";

    private final TokenProvider tokens;
    private final UserDetailsService userDetailsService;
    private final SessionService sessions;

    public BearerTokenFilter(TokenProvider tokens, UserDetailsService userDetailsService) {
        this(tokens, userDetailsService, null);
    }

    public BearerTokenFilter(TokenProvider tokens, UserDetailsService userDetailsService,
                             SessionService sessions) {
        this.tokens = tokens;
        this.userDetailsService = userDetailsService;
        this.sessions = sessions;
    }

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request,
                                    @NonNull HttpServletResponse response,
                                    @NonNull FilterChain chain) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header == null || !header.startsWith(PREFIX)) {
            chain.doFilter(request, response);
            return;
        }

        String token = header.substring(PREFIX.length()).trim();
        if (!token.isEmpty() && tokens.isValid(token)) {
            try {
                String username = tokens.subjectOf(token);
                if (username != null && SecurityContextHolder.getContext().getAuthentication() == null) {
                    UserDetails user = userDetailsService.loadUserByUsername(username);
                    if (user instanceof AppUserPrincipal principal) {
                        // Thu hồi phía server (UC017/UC020/UC025) + trạng thái tài khoản (BR-NV02-08/09).
                        if (principal.getStatus() == com.bluemoon.apartment.domain.vocabulary.AccountStatus.LOCKED
                                || principal.getStatus() == com.bluemoon.apartment.domain.vocabulary.AccountStatus.CANCELLED
                                || principal.getStatus() == com.bluemoon.apartment.domain.vocabulary.AccountStatus.PENDING_ACTIVATION
                                || tokens.versionOf(token) != principal.getTokenVersion()) {
                            SecurityContextHolder.clearContext();
                            chain.doFilter(request, response);
                            return;
                        }
                        // Phiên hạn chế (phải đổi mật khẩu) chỉ đi được các luồng đổi mật khẩu/hồ sơ/đăng xuất.
                        if (principal.isMustChangePassword() && !isRestrictedAllowedPath(request.getRequestURI())) {
                            SecurityContextHolder.clearContext();
                            chain.doFilter(request, response);
                            return;
                        }
                        // UC017/BR-NV02-09: token mang mã phiên chỉ hợp lệ khi phiên còn sống.
                        String sessionId = tokens.sessionIdOf(token);
                        if (sessionId != null && sessions != null) {
                            if (!sessions.isValid(sessionId, username)) {
                                SecurityContextHolder.clearContext();
                                chain.doFilter(request, response);
                                return;
                            }
                            sessions.touch(sessionId, username);
                        }
                    }
                    var authentication = new UsernamePasswordAuthenticationToken(
                            user, null, user.getAuthorities());
                    authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                }
            } catch (UsernameNotFoundException | JwtException | IllegalArgumentException ex) {
                log.debug("Bearer token not accepted: {}", ex.getMessage());
                SecurityContextHolder.clearContext();
            }
        } else {
            log.debug("Bearer token missing or invalid");
        }
        chain.doFilter(request, response);
    }

    private boolean isRestrictedAllowedPath(String uri) {
        return uri != null && (uri.endsWith("/auth/change-password")
                || uri.endsWith("/auth/profile")
                || uri.endsWith("/auth/logout")
                || uri.endsWith("/auth/validate"));
    }
}
