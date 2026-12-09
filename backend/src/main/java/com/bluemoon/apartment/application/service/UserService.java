package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.UserCreateRequest;
import com.bluemoon.apartment.api.request.UserUpdateRequest;
import com.bluemoon.apartment.api.response.UserResponse;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.DuplicateDataException;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Admin-side user management (distinct from public self-registration in AuthService). */
@Service
@Transactional
public class UserService {
    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;

    public UserService(AppUserRepository users, PasswordEncoder passwordEncoder) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public Page<UserResponse> listAll(Pageable pageable) {
        return users.findAll(pageable).map(ResponseMappers::toUserResponse);
    }

    @Transactional(readOnly = true)
    public UserResponse getByUsername(String username) {
        return ResponseMappers.toUserResponse(load(username));
    }

    public UserResponse create(UserCreateRequest request) {
        if (users.existsByUsername(request.username())) {
            throw new DuplicateDataException("Username already exists");
        }
        if (users.existsByEmail(request.email())) {
            throw new DuplicateDataException("Email already exists");
        }
        AppUser saved = users.save(AppUser.builder()
                .id(UUID.randomUUID().toString())
                .username(request.username())
                .password(passwordEncoder.encode(request.password()))
                .email(request.email())
                .name(request.name())
                .roles(request.roles() != null ? request.roles() : Set.of(UserRole.USER))
                .build());
        return ResponseMappers.toUserResponse(saved);
    }

    public UserResponse updateRoles(String username, Set<UserRole> roles) {
        AppUser user = load(username);
        user.setRoles(roles != null ? roles : Set.of());
        return ResponseMappers.toUserResponse(users.save(user));
    }

    public UserResponse update(String username, UserUpdateRequest request) {
        AppUser user = load(username);
        user.setName(request.name());
        user.setEmail(request.email());
        return ResponseMappers.toUserResponse(users.save(user));
    }

    public void delete(String username) {
        users.delete(load(username));
    }

    @Transactional(readOnly = true)
    public List<UserResponse> search(String keyword) {
        return users.findAllByUsernameContainingOrNameContainingOrEmailContaining(keyword, keyword, keyword)
                .stream()
                .map(ResponseMappers::toUserResponse)
                .toList();
    }

    private AppUser load(String username) {
        return users.findByUsername(username)
                .orElseThrow(() -> new EntityNotFoundException("User not found with username: " + username));
    }
}
