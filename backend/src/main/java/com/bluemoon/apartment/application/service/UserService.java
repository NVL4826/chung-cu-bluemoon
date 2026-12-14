package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ActivateAccountRequest;
import com.bluemoon.apartment.api.request.CreateResidentAccountRequest;
import com.bluemoon.apartment.api.request.UserCreateRequest;
import com.bluemoon.apartment.api.request.UserUpdateRequest;
import com.bluemoon.apartment.api.response.AdminResetResponse;
import com.bluemoon.apartment.api.response.ResidentAccountCreatedResponse;
import com.bluemoon.apartment.api.response.UserResponse;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.DuplicateDataException;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.security.PasswordPolicy;
import com.bluemoon.apartment.common.security.UsernameValidator;
import com.bluemoon.apartment.common.validation.ContactValidator;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.AccountSource;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Admin-side user management (distinct from public self-registration in AuthService). */
@Service
@Transactional
public class UserService {
    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final ResidentRepository residents;
    private final ResidencyService residency;

    public UserService(AppUserRepository users, PasswordEncoder passwordEncoder,
                       ResidentRepository residents, ResidencyService residency) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.residents = residents;
        this.residency = residency;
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
        String username = UsernameValidator.validate(request.username());
        String email = ContactValidator.normalizeEmail(request.email());
        if (users.existsByUsername(username)) {
            throw new DuplicateDataException("Username already exists");
        }
        if (email != null && users.existsByEmail(email)) {
            throw new DuplicateDataException("Email already exists");
        }
        String password = PasswordPolicy.validate(request.password(), username, request.name());
        AppUser saved = users.save(AppUser.builder()
                .id(UUID.randomUUID().toString())
                .username(username)
                .password(passwordEncoder.encode(password))
                .email(email)
                .name(request.name().trim())
                .status(AccountStatus.ACTIVE)
                .source(AccountSource.ADMIN_CREATED)
                .roles(request.roles() != null ? request.roles() : Set.of(UserRole.USER))
                .build());
        return ResponseMappers.toUserResponse(saved);
    }

    /**
     * UC018: BQT tạo tài khoản cho hồ sơ cư dân còn đang cư trú, đủ 16 tuổi, chưa có tài khoản
     * chưa hủy. Mật khẩu do hệ thống sinh (BQT không tự đặt), bắt đổi lần đầu, chờ kích hoạt UC019.
     */
    public ResidentAccountCreatedResponse createResidentAccount(CreateResidentAccountRequest request) {
        Resident resident = residents.findById(request.residentId())
                .orElseThrow(() -> new EntityNotFoundException("Resident not found with id: " + request.residentId()));
        requireResidingAndAdult(resident);
        if (users.existsByResidentIdAndStatusNot(resident.getId(), AccountStatus.CANCELLED)) {
            throw new DuplicateDataException("Resident already has a non-cancelled account");
        }
        String username = UsernameValidator.validate(request.username());
        if (users.existsByUsername(username)) {
            throw new DuplicateDataException("Username already exists");
        }
        String temporaryPassword = PasswordPolicy.generate();
        AppUser saved = users.save(AppUser.builder()
                .id(UUID.randomUUID().toString())
                .username(username)
                .password(passwordEncoder.encode(temporaryPassword))
                .email(resident.getEmail())
                .phoneNumber(resident.getPhoneNumber())
                .name(resident.getFullName())
                .resident(resident)
                .status(AccountStatus.PENDING_ACTIVATION)
                .source(AccountSource.ADMIN_CREATED)
                .mustChangePassword(true)
                .roles(Set.of(UserRole.USER))
                .build());
        return new ResidentAccountCreatedResponse(ResponseMappers.toUserResponse(saved), temporaryPassword);
    }

    /** UC019: kích hoạt tài khoản chờ; với tự đăng ký phải đối chiếu khớp thông tin tự khai. */
    public UserResponse activate(String username, ActivateAccountRequest request) {
        AppUser user = load(username);
        if (user.getStatus() != AccountStatus.PENDING_ACTIVATION) {
            throw new InvalidRequestException("Account is not awaiting activation");
        }
        Resident resident = residents.findById(request.residentId())
                .orElseThrow(() -> new EntityNotFoundException("Resident not found with id: " + request.residentId()));
        requireResidingAndAdult(resident);
        if (users.existsByResidentIdAndStatusNot(resident.getId(), AccountStatus.CANCELLED)) {
            throw new DuplicateDataException("Resident already has a non-cancelled account");
        }
        if (user.getSource() == AccountSource.SELF_REGISTERED) {
            if (user.getDeclaredBirthYear() != null && resident.getDateOfBirth() != null
                    && user.getDeclaredBirthYear() != resident.getDateOfBirth().getYear()) {
                throw new InvalidRequestException("Declared birth year does not match the resident record");
            }
            if (user.getDeclaredApartmentNumber() != null && resident.getHousehold() != null
                    && resident.getHousehold().getApartmentNumber() != null
                    && !user.getDeclaredApartmentNumber().equalsIgnoreCase(
                            resident.getHousehold().getApartmentNumber().trim())) {
                throw new InvalidRequestException("Declared apartment number does not match the resident record");
            }
        }
        user.setResident(resident);
        user.setStatus(AccountStatus.ACTIVE);
        return ResponseMappers.toUserResponse(users.save(user));
    }

    /** UC019: từ chối kích hoạt bắt buộc lý do; tài khoản chuyển đã hủy và giải phóng hồ sơ. */
    public UserResponse reject(String username, String reason) {
        AppUser user = load(username);
        if (user.getStatus() != AccountStatus.PENDING_ACTIVATION) {
            throw new InvalidRequestException("Account is not awaiting activation");
        }
        String checkedReason = requireReason(reason);
        user.setStatus(AccountStatus.CANCELLED);
        user.setLockReason(checkedReason);
        user.setResident(null);
        bumpVersion(user);
        return ResponseMappers.toUserResponse(users.save(user));
    }

    /** UC020: khóa tài khoản đang hoạt động, thu hồi mọi phiên. */
    public UserResponse lock(String username, String reason) {
        AppUser user = load(username);
        if (user.getStatus() != AccountStatus.ACTIVE) {
            throw new InvalidRequestException("Only an active account can be locked");
        }
        String checkedReason = requireReason(reason);
        user.setStatus(AccountStatus.LOCKED);
        user.setLockReason(checkedReason);
        bumpVersion(user);
        return ResponseMappers.toUserResponse(users.save(user));
    }

    /** UC020: mở khóa chỉ khi hồ sơ gắn (nếu có) còn đang cư trú. */
    public UserResponse unlock(String username) {
        AppUser user = load(username);
        if (user.getStatus() != AccountStatus.LOCKED) {
            throw new InvalidRequestException("Only a locked account can be unlocked");
        }
        if (user.getResident() != null) {
            requireResiding(user.getResident());
        }
        user.setStatus(AccountStatus.ACTIVE);
        user.setLockReason(null);
        user.setFailedLoginCount(0);
        user.setLockedUntil(null);
        return ResponseMappers.toUserResponse(users.save(user));
    }

    /** UC020: hủy tài khoản (không xoá cứng); tên đăng nhập được giữ theo SRS khi đã từng hoạt động. */
    public UserResponse cancel(String username, String reason) {
        AppUser user = load(username);
        if (user.getStatus() == AccountStatus.CANCELLED) {
            throw new InvalidRequestException("Account has already been cancelled");
        }
        user.setStatus(AccountStatus.CANCELLED);
        user.setLockReason(reason == null ? null : requireReason(reason));
        bumpVersion(user);
        return ResponseMappers.toUserResponse(users.save(user));
    }

    /** UC025: BQT đặt lại mật khẩu — hệ thống sinh, bắt đổi lần đầu, thu hồi mọi phiên cũ. */
    public AdminResetResponse adminResetPassword(String username) {
        AppUser user = load(username);
        if (user.getStatus() == AccountStatus.CANCELLED) {
            throw new InvalidRequestException("Cannot reset password of a cancelled account");
        }
        String temporaryPassword = PasswordPolicy.generate();
        user.setPassword(passwordEncoder.encode(temporaryPassword));
        user.setMustChangePassword(true);
        user.setPasswordInvalidated(false);
        user.setFailedLoginCount(0);
        user.setLockedUntil(null);
        user.setCurrentPasswordWrongCount(0);
        bumpVersion(user);
        users.save(user);
        return new AdminResetResponse(user.getUsername(), temporaryPassword);
    }

    /** UC024: tra cứu tài khoản; mặc định chỉ gồm tài khoản chưa hủy, có thể lọc trạng thái/nguồn tạo. */
    @Transactional(readOnly = true)
    public Page<UserResponse> listAccounts(AccountStatus status, AccountSource source, Pageable pageable) {
        AccountStatus effectiveStatus = status;
        List<UserResponse> filtered = users.findAll().stream()
                .filter(u -> effectiveStatus == null
                        ? u.getStatus() != AccountStatus.CANCELLED
                        : u.getStatus() == effectiveStatus)
                .filter(u -> source == null || u.getSource() == source)
                .sorted(java.util.Comparator.comparing(AppUser::getUsername, String.CASE_INSENSITIVE_ORDER))
                .map(ResponseMappers::toUserResponse)
                .toList();
        int from = Math.min((int) pageable.getOffset(), filtered.size());
        int to = Math.min(from + pageable.getPageSize(), filtered.size());
        return new PageImpl<>(filtered.subList(from, to),
                PageRequest.of(pageable.getPageNumber(), pageable.getPageSize()), filtered.size());
    }

    private void requireResidingAndAdult(Resident resident) {
        requireResiding(resident);
        int age = LocalDate.now().getYear()
                - (resident.getDateOfBirth() == null ? LocalDate.now().getYear() : resident.getDateOfBirth().getYear());
        if (age < 16) {
            throw new InvalidRequestException("Resident must be at least 16 years old");
        }
    }

    private void requireResiding(Resident resident) {
        if (!residency.isResiding(resident.getId())) {
            throw new InvalidRequestException("Resident is no longer residing");
        }
    }

    private String requireReason(String reason) {
        if (reason == null || reason.isBlank()) {
            throw new InvalidRequestException("Reason is required");
        }
        return reason.trim();
    }

    private void bumpVersion(AppUser user) {
        user.setTokenVersion((user.getTokenVersion() == null ? 0 : user.getTokenVersion()) + 1);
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

    /** Hủy mềm (UC020): giữ bản ghi/trạng thái đã hủy thay vì xoá cứng như trước. */
    public void delete(String username) {
        AppUser user = load(username);
        if (user.getStatus() != AccountStatus.CANCELLED) {
            user.setStatus(AccountStatus.CANCELLED);
            bumpVersion(user);
            users.save(user);
        }
    }

    @Transactional(readOnly = true)
    public List<UserResponse> search(String keyword) {
        return users.findAllByUsernameContainingOrNameContainingOrEmailContaining(keyword, keyword, keyword)
                .stream()
                .map(ResponseMappers::toUserResponse)
                .toList();
    }

    private AppUser load(String username) {
        return users.findByUsername(UsernameValidator.normalize(username))
                .orElseThrow(() -> new EntityNotFoundException("User not found with username: " + username));
    }
}
