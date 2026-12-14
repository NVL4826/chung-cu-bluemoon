package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.UserSession;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserSessionRepository extends JpaRepository<UserSession, String> {
    Optional<UserSession> findByIdAndUsername(String id, String username);

    List<UserSession> findAllByUsernameAndRevokedAtIsNull(String username);
}
