package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface AppUserRepository extends JpaRepository<AppUser, String> {
    Optional<AppUser> findByUsername(String username);

    Optional<AppUser> findByEmail(String email);

    boolean existsByUsername(String username);

    /** Có tài khoản nào mang vai trò này không (bootstrap SUPER_ADMIN kiểm tra trước khi tạo root). */
    @Query("select count(u) > 0 from AppUser u join u.roles r where r = :role")
    boolean existsByRole(@Param("role") UserRole role);

    boolean existsByEmail(String email);

    boolean existsByResidentIdAndStatusNot(Integer residentId, AccountStatus status);

    long countByStatus(AccountStatus status);

    Optional<AppUser> findByResetCode(String resetCode);

    List<AppUser> findAllByUsernameContainingOrNameContainingOrEmailContaining(
            String username, String name, String email);

    List<AppUser> findAllByStatus(AccountStatus status);

    List<AppUser> findAllByResidentHouseholdIdAndStatus(Integer householdId, AccountStatus status);
}
