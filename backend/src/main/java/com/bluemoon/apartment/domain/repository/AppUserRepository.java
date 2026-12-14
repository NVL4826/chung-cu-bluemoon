package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AppUserRepository extends JpaRepository<AppUser, String> {
    Optional<AppUser> findByUsername(String username);

    Optional<AppUser> findByEmail(String email);

    boolean existsByUsername(String username);

    boolean existsByEmail(String email);

    boolean existsByResidentIdAndStatusNot(Integer residentId, AccountStatus status);

    long countByStatus(AccountStatus status);

    Optional<AppUser> findByResetCode(String resetCode);

    List<AppUser> findAllByUsernameContainingOrNameContainingOrEmailContaining(
            String username, String name, String email);

    List<AppUser> findAllByStatus(AccountStatus status);

    List<AppUser> findAllByResidentHouseholdIdAndStatus(Integer householdId, AccountStatus status);
}
