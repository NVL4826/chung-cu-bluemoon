package com.bluemoon.apartment.common.security;

import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.User;

import java.util.Collection;

/** UserDetails kèm trạng thái tài khoản/phiên để BearerTokenFilter ra quyết định thu hồi. */
public class AppUserPrincipal extends User {
    private final AccountStatus status;
    private final int tokenVersion;
    private final boolean mustChangePassword;

    public AppUserPrincipal(String username, String password, Collection<? extends GrantedAuthority> authorities,
                            AccountStatus status, int tokenVersion, boolean mustChangePassword) {
        super(username, password, authorities);
        this.status = status;
        this.tokenVersion = tokenVersion;
        this.mustChangePassword = mustChangePassword;
    }

    public AccountStatus getStatus() {
        return status;
    }

    public int getTokenVersion() {
        return tokenVersion;
    }

    public boolean isMustChangePassword() {
        return mustChangePassword;
    }
}
