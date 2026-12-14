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
import com.bluemoon.apartment.common.error.ForbiddenException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.validation.TextSearch;
import com.bluemoon.apartment.common.security.PasswordPolicy;
import com.bluemoon.apartment.common.security.UsernameValidator;
import com.bluemoon.apartment.common.validation.ContactValidator;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Household;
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
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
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
    private final HistoryRecordService history;

    public UserService(AppUserRepository users, PasswordEncoder passwordEncoder,
                       ResidentRepository residents, ResidencyService residency) {
        this(users, passwordEncoder, residents, residency, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public UserService(AppUserRepository users, PasswordEncoder passwordEncoder,
                       ResidentRepository residents, ResidencyService residency,
                       HistoryRecordService history) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.residents = residents;
        this.residency = residency;
        this.history = history;
    }

    /**
     * Phân tầng quản trị: ADMIN thường không được tạo/thăng cấp tài khoản admin và không được
     * đụng tài khoản SUPER_ADMIN (sửa/xoá/đặt lại mật khẩu/đổi vai trò). Chỉ áp khi có người
     * dùng đã xác thực trên luồng HTTP/JWT; gọi nội bộ/hệ thống (không ngữ cảnh xác thực) bỏ qua.
     */
    private void requireSuperAdmin(String action) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getName())) {
            return;
        }
        boolean superAdmin = auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_SUPER_ADMIN".equals(a.getAuthority()));
        if (!superAdmin) {
            throw new ForbiddenException("Only a super admin can " + action);
        }
    }

    private void requireSuperAdminForTarget(AppUser target, String action) {
        if (target.getRoles() != null && target.getRoles().contains(UserRole.SUPER_ADMIN)) {
            requireSuperAdmin(action);
        }
    }

    private static boolean hasAdminRole(Set<UserRole> roles) {
        return roles != null && (roles.contains(UserRole.ADMIN) || roles.contains(UserRole.SUPER_ADMIN));
    }

    /** C1: ghi vết tài khoản (entityId dạng chuỗi vì AppUser dùng id UUID). */
    private void record(AppUser user, String actionType, String details) {
        if (history != null && user != null && user.getId() != null) {
            history.recordAction("AppUser", user.getId(), actionType, details);
        }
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
        // ADMIN thường tạo được tài khoản USER thuần; tạo tài khoản admin chỉ dành cho SUPER_ADMIN.
        if (hasAdminRole(request.roles())) {
            requireSuperAdmin("create administrator accounts");
        }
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
        record(saved, "CREATE", "username: -> " + username + "; status: -> ACTIVE; source: -> ADMIN_CREATED");
        return ResponseMappers.toUserResponse(saved);
    }

    /**
     * UC018: hiển thị thông tin hồ sơ cư dân chỉ xem trước khi tạo tài khoản, kèm điều kiện
     * đủ hay không (còn cư trú, đủ 16 tuổi, chưa có tài khoản chưa huỷ) làm một lần truy vấn đọc.
     */
    @Transactional(readOnly = true)
    public com.bluemoon.apartment.api.response.ResidentAccountPreviewResponse residentAccountPreview(Integer residentId) {
        Resident resident = residents.findById(residentId)
                .orElseThrow(() -> new EntityNotFoundException("Resident not found with id: " + residentId));
        boolean residing = residency.isResiding(resident.getId());
        Integer age = resident.getDateOfBirth() == null ? null
                : java.time.LocalDate.now().getYear() - resident.getDateOfBirth().getYear();
        boolean hasAccount = users.existsByResidentIdAndStatusNot(resident.getId(), AccountStatus.CANCELLED);
        String blocked = null;
        if (!residing) {
            blocked = "Resident is no longer residing";
        } else if (age == null || age < 16) {
            blocked = "Resident must be at least 16 years old";
        } else if (hasAccount) {
            blocked = "Resident already has a non-cancelled account";
        }
        Household household = resident.getHousehold();
        return new com.bluemoon.apartment.api.response.ResidentAccountPreviewResponse(
                resident.getId(), resident.getFullName(), resident.getDateOfBirth(), resident.getGender(),
                household == null ? null : household.getId(),
                household == null ? null : household.getHouseholdCode(),
                household == null ? null : household.getApartmentNumber(),
                residing, age, blocked == null, blocked);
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
        // C2 (UC018): kiểm lại ngay trước khi lưu để thu hẹp cửa sổ race trùng tên/hồ sơ.
        if (users.existsByResidentIdAndStatusNot(resident.getId(), AccountStatus.CANCELLED)) {
            throw new DuplicateDataException("Resident already has a non-cancelled account");
        }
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
        record(saved, "CREATE_RESIDENT_ACCOUNT",
                "username: -> " + username + "; residentId: -> " + resident.getId()
                        + "; status: -> PENDING_ACTIVATION");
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
            // UC019: đối chiếu đủ ba trường tự khai — họ tên (không dấu), năm sinh, số căn.
            if (normalizeName(user.getName()) != null && resident.getFullName() != null
                    && !normalizeName(user.getName()).equals(normalizeName(resident.getFullName()))) {
                throw new InvalidRequestException("Declared full name does not match the resident record");
            }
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
        // C3 (UC019 luồng 4a + UC024): ghi mốc kích hoạt và dấu hiệu xác minh trực tiếp của BQT.
        user.setActivatedAt(java.time.LocalDateTime.now());
        user.setIdentityVerified(request.identityVerified());
        user.setVerificationMethod(request.verificationMethod() == null || request.verificationMethod().isBlank()
                ? null : request.verificationMethod().trim().toUpperCase(java.util.Locale.ROOT));
        // C2 (UC019): kiểm lại hồ sơ chưa có tài khoản khác ngay trước khi lưu.
        if (users.existsByResidentIdAndStatusNot(resident.getId(), AccountStatus.CANCELLED)) {
            throw new DuplicateDataException("Resident already has a non-cancelled account");
        }
        AppUser saved = users.save(user);
        record(saved, "ACTIVATE", "status: PENDING_ACTIVATION -> ACTIVE; residentId: -> " + resident.getId()
                + "; identityVerified: -> " + request.identityVerified()
                + "; verificationMethod: -> " + user.getVerificationMethod());
        return ResponseMappers.toUserResponse(saved);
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
        // UC019: từ chối kích hoạt giải phóng tên đăng nhập để đăng ký lại được.
        releaseUsername(user);
        bumpVersion(user);
        AppUser saved = users.save(user);
        record(saved, "REJECT_ACTIVATION",
                "status: PENDING_ACTIVATION -> CANCELLED; reason: " + checkedReason
                        + "; usernameReleased: -> true");
        return ResponseMappers.toUserResponse(saved);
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
        AppUser saved = users.save(user);
        record(saved, "LOCK", "status: ACTIVE -> LOCKED; reason: " + checkedReason);
        return ResponseMappers.toUserResponse(saved);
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
        // UC020: mở khoá không xoá bộ đếm sai liên tiếp/giới hạn đã tích luỹ do đăng nhập sai.
        AppUser saved = users.save(user);
        record(saved, "UNLOCK", "status: LOCKED -> ACTIVE");
        return ResponseMappers.toUserResponse(saved);
    }

    /** UC020: hủy tài khoản (không xoá cứng); tên đăng nhập được giữ theo SRS khi đã từng hoạt động. */
    public UserResponse cancel(String username, String reason) {
        AppUser user = load(username);
        if (user.getStatus() == AccountStatus.CANCELLED) {
            throw new InvalidRequestException("Account has already been cancelled");
        }
        // UC020/UC019: tài khoản chờ kích hoạt kết thúc bằng Từ chối, không dùng đường Huỷ này.
        if (user.getStatus() == AccountStatus.PENDING_ACTIVATION) {
            throw new InvalidRequestException("Account awaiting activation must be rejected, not cancelled");
        }
        user.setStatus(AccountStatus.CANCELLED);
        user.setLockReason(reason == null ? null : requireReason(reason));
        // UC020: huỷ giải phóng hồ sơ cư dân để có thể cấp tài khoản mới cho cùng hồ sơ.
        user.setResident(null);
        bumpVersion(user);
        AppUser saved = users.save(user);
        record(saved, "CANCEL", "status: -> CANCELLED; reason: " + user.getLockReason());
        return ResponseMappers.toUserResponse(saved);
    }

    /** UC025: BQT đặt lại mật khẩu — hệ thống sinh, bắt đổi lần đầu, thu hồi mọi phiên cũ. */
    public AdminResetResponse adminResetPassword(String username) {
        return adminResetPassword(username, null);
    }

    /**
     * C3 (UC025): đặt lại mật khẩu kèm xác minh trực tiếp tùy chọn — khi body gửi kèm, BQT phải xác
     * nhận đã xác minh trực tiếp (directVerified=true); kiểm lại trạng thái ngay trước khi lưu.
     */
    public AdminResetResponse adminResetPassword(String username, Boolean directVerified) {
        if (directVerified != null && !directVerified) {
            throw new InvalidRequestException("Direct identity verification is required to reset this password");
        }
        AppUser user = load(username);
        requireSuperAdminForTarget(user, "reset a super admin's password");
        if (user.getStatus() == AccountStatus.CANCELLED) {
            throw new InvalidRequestException("Cannot reset password of a cancelled account");
        }
        // UC025 luồng 3b: tài khoản tự đăng ký đang chờ không đặt lại mật khẩu, phải qua UC019.
        if (user.getStatus() == AccountStatus.PENDING_ACTIVATION
                && user.getSource() == AccountSource.SELF_REGISTERED) {
            throw new InvalidRequestException(
                    "Password reset does not apply to a self-registered account awaiting activation");
        }
        String temporaryPassword = PasswordPolicy.generate();
        user.setPassword(passwordEncoder.encode(temporaryPassword));
        user.setMustChangePassword(true);
        user.setPasswordInvalidated(false);
        user.setFailedLoginCount(0);
        user.setLockedUntil(null);
        user.setCurrentPasswordWrongCount(0);
        bumpVersion(user);
        // C3 (UC025): kiểm lại trạng thái ngay trước khi lưu trên bản ghi vừa tải lại.
        AppUser current = users.findByUsername(user.getUsername()).orElse(user);
        if (current.getStatus() == AccountStatus.CANCELLED) {
            throw new InvalidRequestException("Cannot reset password of a cancelled account");
        }
        if (current.getStatus() == AccountStatus.PENDING_ACTIVATION
                && current.getSource() == AccountSource.SELF_REGISTERED) {
            throw new InvalidRequestException(
                    "Password reset does not apply to a self-registered account awaiting activation");
        }
        users.save(user);
        record(user, "RESET_PASSWORD", "mustChangePassword: -> true; sessions: -> revoked"
                + "; directVerified: -> " + directVerified);
        return new AdminResetResponse(user.getUsername(), temporaryPassword);
    }

    /** UC024: tra cứu tài khoản; mặc định chỉ gồm tài khoản chưa hủy, có thể lọc trạng thái/nguồn tạo. */
    @Transactional(readOnly = true)
    public Page<UserResponse> listAccounts(AccountStatus status, AccountSource source, Pageable pageable) {
        return listAccounts(status, source, null, null, null, pageable);
    }

    /**
     * UC024: thêm lọc tên đăng nhập chứa chuỗi (trim, chữ thường), họ tên hồ sơ cư dân gắn
     * (không dấu) và số căn hộ hiện tại/gần nhất của hồ sơ gắn. Mặc định loại tài khoản đã huỷ.
     */
    @Transactional(readOnly = true)
    public Page<UserResponse> listAccounts(AccountStatus status, AccountSource source, String username,
                                           String residentName, String apartmentNumber, Pageable pageable) {
        if (pageable.getPageSize() != 5 && pageable.getPageSize() != 10 && pageable.getPageSize() != 20) {
            throw new InvalidRequestException("Page size must be one of 5, 10, 20");
        }
        AccountStatus effectiveStatus = status;
        String apartmentFilter = TextSearch.trimToNull(apartmentNumber);
        List<UserResponse> filtered = users.findAll().stream()
                .filter(u -> effectiveStatus == null
                        ? u.getStatus() != AccountStatus.CANCELLED
                        : u.getStatus() == effectiveStatus)
                .filter(u -> source == null || u.getSource() == source)
                .sorted(java.util.Comparator.comparing(AppUser::getUsername, String.CASE_INSENSITIVE_ORDER))
                .map(ResponseMappers::toUserResponse)
                .filter(r -> TextSearch.containsIgnoreCase(r.username(), username))
                .filter(r -> TextSearch.containsNormalized(r.residentFullName(), residentName))
                .filter(r -> apartmentFilter == null || apartmentFilter.equalsIgnoreCase(
                        r.apartmentNumber() == null ? "" : r.apartmentNumber().trim()))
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
        // ADMIN thường không thăng cấp ai lên admin và không đổi vai trò của SUPER_ADMIN.
        if (hasAdminRole(roles)) {
            requireSuperAdmin("grant administrator roles");
        }
        requireSuperAdminForTarget(user, "change a super admin's roles");
        Set<UserRole> oldRoles = user.getRoles();
        user.setRoles(roles != null ? roles : Set.of());
        AppUser saved = users.save(user);
        record(saved, "UPDATE_ROLES", "roles: " + oldRoles + " -> " + saved.getRoles());
        return ResponseMappers.toUserResponse(saved);
    }

    public UserResponse update(String username, UserUpdateRequest request) {
        AppUser user = load(username);
        requireSuperAdminForTarget(user, "edit a super admin account");
        String oldName = user.getName();
        String oldEmail = user.getEmail();
        user.setName(request.name());
        user.setEmail(request.email());
        AppUser saved = users.save(user);
        record(saved, "UPDATE", "name: " + oldName + " -> " + saved.getName()
                + "; email: " + oldEmail + " -> " + saved.getEmail());
        return ResponseMappers.toUserResponse(saved);
    }

    /** Hủy mềm (UC020): giữ bản ghi/trạng thái đã hủy thay vì xoá cứng như trước. */
    public void delete(String username) {
        AppUser user = load(username);
        requireSuperAdminForTarget(user, "delete a super admin account");
        if (user.getStatus() != AccountStatus.CANCELLED) {
            user.setStatus(AccountStatus.CANCELLED);
            user.setResident(null);
            bumpVersion(user);
            users.save(user);
            record(user, "CANCEL", "status: -> CANCELLED; via: delete");
        }
    }

    /**
     * C3 (UC021 mục 5.3): tự huỷ tài khoản tự đăng ký còn chờ kích hoạt sau 30 ngày (giải phóng tên
     * đăng nhập để đăng ký lại được); ghi vết AUTO_CANCEL_PENDING do hệ thống thực hiện.
     */
    @Transactional
    public int autoCancelStalePendingRegistrations() {
        java.time.LocalDateTime cutoff = java.time.LocalDateTime.now().minusDays(30);
        int cancelled = 0;
        for (AppUser user : users.findAll()) {
            if (user.getStatus() != AccountStatus.PENDING_ACTIVATION
                    || user.getSource() != AccountSource.SELF_REGISTERED
                    || user.getRegistrationRequestedAt() == null
                    || !user.getRegistrationRequestedAt().isBefore(cutoff)) {
                continue;
            }
            String originalUsername = user.getUsername();
            user.setStatus(AccountStatus.CANCELLED);
            releaseUsername(user);
            bumpVersion(user);
            users.save(user);
            record(user, "AUTO_CANCEL_PENDING",
                    "status: PENDING_ACTIVATION -> CANCELLED; usernameReleased: " + originalUsername);
            cancelled++;
        }
        return cancelled;
    }

    /** Giải phóng tên đăng nhập khi tài khoản chờ bị từ chối/huỷ: đổi tên bản ghi cũ sang tên hậu tố. */
    private void releaseUsername(AppUser user) {
        user.setUsername(user.getUsername() + "~" + UUID.randomUUID().toString().substring(0, 8));
    }

    /** Chuẩn hoá họ tên để đối chiếu tự khai (UC019): bỏ dấu, thường hoá, gộp khoảng trắng. */
    static String normalizeName(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String decomposed = java.text.Normalizer.normalize(raw.trim(), java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "");
        return decomposed.toLowerCase(java.util.Locale.ROOT).replaceAll("\\s+", " ");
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
