package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Phạm vi cư dân theo khung NV02 BR-NV02-03: tài khoản → hồ sơ Cư dân → hộ tại thời điểm thao tác;
 * hồ sơ đã kết thúc cư trú/chuyển đi thì ngoài phạm vi (SRS NV06).
 */
@Service
@Transactional(readOnly = true)
public class AccountScope {
    private final AppUserRepository users;
    private final ResidencyService residency;

    public AccountScope(AppUserRepository users, ResidencyService residency) {
        this.users = users;
        this.residency = residency;
    }

    public String requireUsername() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getName())) {
            throw new InvalidRequestException("Resident account is required for this action");
        }
        return authentication.getName();
    }

    public AppUser requireAccount() {
        return users.findByUsername(requireUsername())
                .orElseThrow(() -> new InvalidRequestException("Resident account is required for this action"));
    }

    public Household requireHousehold() {
        AppUser account = requireAccount();
        if (account.getResident() == null || account.getResident().getHousehold() == null) {
            throw new InvalidRequestException("Account is not linked to a household");
        }
        if (!residency.isResiding(account.getResident().getId())) {
            throw new InvalidRequestException("Residency of this household has ended");
        }
        return account.getResident().getHousehold();
    }

    /** Ban quản trị (ADMIN thường và SUPER_ADMIN root) xem/thao tác được mọi hộ; cư dân chỉ trong hộ gắn với tài khoản. */
    public boolean isAdmin() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.isAuthenticated()
                && authentication.getAuthorities().stream()
                        .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority())
                                || "ROLE_SUPER_ADMIN".equals(a.getAuthority()));
    }

    public void requireHouseholdAccess(Integer householdId) {
        if (isAdmin()) {
            return;
        }
        Household household = requireHousehold();
        if (!household.getId().equals(householdId)) {
            throw new InvalidRequestException("Resource does not belong to your household");
        }
    }
}
