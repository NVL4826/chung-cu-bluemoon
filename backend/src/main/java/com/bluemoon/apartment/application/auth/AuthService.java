package com.bluemoon.apartment.application.auth;

import com.bluemoon.apartment.api.request.ChangePasswordRequest;
import com.bluemoon.apartment.api.request.ForgotPasswordRequest;
import com.bluemoon.apartment.api.request.LoginRequest;
import com.bluemoon.apartment.api.request.ProfileUpdateRequest;
import com.bluemoon.apartment.api.request.RegisterRequest;
import com.bluemoon.apartment.api.request.ResetPasswordRequest;
import com.bluemoon.apartment.api.response.AuthResponse;
import com.bluemoon.apartment.api.response.UserResponse;
import com.bluemoon.apartment.application.mail.MailGateway;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.application.service.HistoryRecordService;
import com.bluemoon.apartment.application.service.ResidencyService;
import com.bluemoon.apartment.common.error.DuplicateDataException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.error.UnauthenticatedException;
import com.bluemoon.apartment.common.security.PasswordPolicy;
import com.bluemoon.apartment.common.security.SessionService;
import com.bluemoon.apartment.common.security.TokenProvider;
import com.bluemoon.apartment.common.security.UsernameValidator;
import com.bluemoon.apartment.common.validation.ContactValidator;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.vocabulary.AccountSource;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Xác thực theo SRS NV02: chính sách mật khẩu BR-NV02-07 (kèm khóa sai liên tiếp),
 * trạng thái tài khoản chờ kích hoạt/đang hoạt động/bị khóa/đã hủy, kiểm tra hồ sơ còn
 * đang cư trú khi đăng nhập (BR-NV02-08), phiên hạn chế phải đổi mật khẩu (BR-NV02-09)
 * và phiên theo thiết bị cho UC017 (mở/thu hồi qua SessionService, JWT mang mã phiên).
 */
@Service
@Transactional
@lombok.extern.slf4j.Slf4j
public class AuthService {
    private static final int MAX_FAILED_LOGINS_BEFORE_INVALIDATION = 30;
    private static final int MAX_CURRENT_PASSWORD_WRONG = 5;
    private static final int MAX_RESET_ATTEMPTS = 5;

    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final TokenProvider tokens;
    private final MailGateway mail;
    private final ResidencyService residency;
    private final SessionService sessions;
    private final HistoryRecordService history;

    /** C3 (UC021): token chống bot khi tự đăng ký; cấu hình registration.captcha-token (trống = không kiểm). */
    @org.springframework.beans.factory.annotation.Value("${registration.captcha-token:}")
    private String registrationCaptchaToken;

    /** Giao dịch quản lý để chạy cập nhật bộ đếm sai liên tiếp trong giao dịch riêng (trụ được khi đăng nhập ném lỗi). */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private org.springframework.transaction.PlatformTransactionManager transactionManager;

    /** Nhịp đăng ký theo nguồn trong tiến trình (UC021: 5/giờ, 10/24 giờ từ một nguồn). */
    private final Map<String, CopyOnWriteArrayList<LocalDateTime>> registrationAttempts = new ConcurrentHashMap<>();

    public AuthService(AppUserRepository users, PasswordEncoder passwordEncoder,
                       TokenProvider tokens, MailGateway mail, ResidencyService residency) {
        this(users, passwordEncoder, tokens, mail, residency, null, null);
    }

    public AuthService(AppUserRepository users, PasswordEncoder passwordEncoder,
                       TokenProvider tokens, MailGateway mail, ResidencyService residency,
                       SessionService sessions) {
        this(users, passwordEncoder, tokens, mail, residency, sessions, null);
    }

    @Autowired
    public AuthService(AppUserRepository users, PasswordEncoder passwordEncoder,
                       TokenProvider tokens, MailGateway mail, ResidencyService residency,
                       SessionService sessions, HistoryRecordService history) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.tokens = tokens;
        this.mail = mail;
        this.residency = residency;
        this.sessions = sessions;
        this.history = history;
    }

    /** C1: ghi vết tài khoản (entityId dạng chuỗi vì AppUser dùng id UUID). */
    private void record(String userId, String actionType, String details) {
        if (history != null && userId != null) {
            history.recordAction("AppUser", userId, actionType, details);
        }
    }

    /** UC021: tự đăng ký chỉ tạo tài khoản chờ kích hoạt, chưa gắn hồ sơ, không mở phiên. */
    public AuthResponse register(RegisterRequest request) {
        if (registrationCaptchaToken != null && !registrationCaptchaToken.isBlank()
                && !registrationCaptchaToken.equals(request.captchaToken())) {
            throw new InvalidRequestException("Captcha verification failed");
        }
        requireText(request.username(), "Username is required");
        requireText(request.name(), "Name is required");
        // UC021: SĐT, năm sinh và số căn tự khai là bắt buộc để BQT đối chiếu khi kích hoạt (UC019).
        if (isBlank(request.phoneNumber())) {
            throw new InvalidRequestException("Phone number is required");
        }
        if (request.birthYear() == null) {
            throw new InvalidRequestException("Birth year is required");
        }
        if (isBlank(request.apartmentNumber())) {
            throw new InvalidRequestException("Apartment number is required");
        }
        String username = UsernameValidator.validate(request.username());
        String email = ContactValidator.normalizeEmail(request.email());

        if (users.findByUsername(username).isPresent()) {
            throw new DuplicateDataException("Username is already taken");
        }
        // Email liên lạc được trùng giữa các tài khoản (UC022) nên không chặn trùng ở đây.
        checkRegistrationRateLimit(email != null ? email : username);
        String password = PasswordPolicy.validate(request.password(), username, request.name());
        String phone = ContactValidator.normalizeIndividualPhone(request.phoneNumber());
        if (request.birthYear() < 1900 || request.birthYear() > LocalDateTime.now().getYear()) {
            throw new InvalidRequestException("Birth year must be between 1900 and the current year");
        }

        // Public sign-up never honours roles sent by the client: everyone starts as USER.
        AppUser user = AppUser.builder()
                .id(UUID.randomUUID().toString())
                .username(username)
                .password(passwordEncoder.encode(password))
                .email(email)
                .name(request.name().trim())
                .phoneNumber(phone)
                .status(AccountStatus.PENDING_ACTIVATION)
                .source(AccountSource.SELF_REGISTERED)
                .declaredBirthYear(request.birthYear())
                .declaredApartmentNumber(
                        request.apartmentNumber() == null ? null : request.apartmentNumber().trim())
                .registrationRequestedAt(LocalDateTime.now())
                .roles(Set.of(UserRole.USER))
                .build();
        users.save(user);
        record(user.getId(), "REGISTER",
                "username: -> " + username + "; status: -> PENDING_ACTIVATION; source: -> SELF_REGISTERED");
        return new AuthResponse("Registration submitted; account awaits activation", null);
    }

    public AuthResponse login(LoginRequest request) {
        if (isBlank(request.username()) || isBlank(request.password())
                || request.password().length() > 128) {
            recordLoginFailure(safeNormalized(request.username()), null, "reason: invalid credentials input");
            throw new UnauthenticatedException("Invalid username or password");
        }
        String normalized = UsernameValidator.normalize(request.username());
        AppUser user = users.findByUsername(normalized)
                .orElseGet(() -> {
                    recordLoginFailure(normalized, null, "reason: unknown username");
                    throw new UnauthenticatedException("Invalid username or password");
                });

        LocalDateTime now = LocalDateTime.now();
        if (user.getLockedUntil() != null && user.getLockedUntil().isAfter(now)) {
            recordLoginFailure(user.getId(), user, "reason: temporarily locked until " + user.getLockedUntil());
            throw new UnauthenticatedException("Account is temporarily locked");
        }
        // UC016: xác thực mật khẩu TRƯỚC; chỉ khi mật khẩu đúng mới báo trạng thái tài khoản
        // (đang chờ/khoá/đã huỷ), tránh lộ trạng thái cho người nhập sai mật khẩu.
        if (!passwordEncoder.matches(nfc(request.password()), user.getPassword())) {
            registerFailedLogin(user, now);
            recordLoginFailure(user.getId(), user,
                    "reason: wrong password; failedLoginCount: -> " + user.getFailedLoginCount()
                            + (Boolean.TRUE.equals(user.getPasswordInvalidated()) ? "; passwordInvalidated: -> true" : ""));
            throw new UnauthenticatedException("Invalid username or password");
        }
        if (Boolean.TRUE.equals(user.getPasswordInvalidated())) {
            recordLoginFailure(user.getId(), user, "reason: password invalidated");
            throw new UnauthenticatedException("Invalid username or password");
        }
        AccountStatus status = user.getStatus() == null ? AccountStatus.ACTIVE : user.getStatus();
        switch (status) {
            case PENDING_ACTIVATION -> {
                recordLoginFailure(user.getId(), user, "reason: account not activated");
                throw new UnauthenticatedException("Account is not activated yet");
            }
            case LOCKED -> {
                recordLoginFailure(user.getId(), user, "reason: account locked");
                throw new UnauthenticatedException("Account is locked");
            }
            case CANCELLED -> {
                recordLoginFailure(user.getId(), user, "reason: account cancelled");
                throw new UnauthenticatedException("Account has been cancelled");
            }
            case ACTIVE -> { /* fall through */ }
        }

        // BR-NV02-08: hồ sơ đã kết thúc cư trú thì không mở được phiên mới và kết thúc mọi phiên cũ.
        if (user.getResident() != null && !residency.isResiding(user.getResident().getId())) {
            user.setTokenVersion(version(user) + 1);
            users.save(user);
            recordLoginFailure(user.getId(), user, "reason: residency ended");
            throw new UnauthenticatedException("Account no longer has access");
        }

        user.setFailedLoginCount(0);
        user.setLockedUntil(null);
        user.setCurrentPasswordWrongCount(0);
        user.setLastLoginAt(now);
        users.save(user);

        record(user.getId(), "LOGIN", "lastLoginAt: -> " + now
                + (Boolean.TRUE.equals(user.getMustChangePassword()) ? "; restricted: -> true" : ""));
        boolean restricted = Boolean.TRUE.equals(user.getMustChangePassword());
        String sessionId = sessions == null ? null : sessions.open(user.getUsername(), currentDeviceInfo());
        String token = tokens.createToken(user.getUsername(), user.getRoles(), version(user), restricted, sessionId);
        return new AuthResponse("User logged in successfully", token);
    }

    /** UC017: User-Agent của request hiện tại (nếu có) để ghi thông tin thiết bị của phiên. */
    private String currentDeviceInfo() {
        var attrs = org.springframework.web.context.request.RequestContextHolder.getRequestAttributes();
        if (attrs instanceof org.springframework.web.context.request.ServletRequestAttributes servletAttrs) {
            String ua = servletAttrs.getRequest().getHeader("User-Agent");
            if (ua != null && !ua.isBlank()) {
                return ua.length() > 255 ? ua.substring(0, 255) : ua;
            }
        }
        return null;
    }

    /** UC017: đăng xuất chỉ thu hồi phiên trên thiết bị hiện tại. */
    public void logout(String username) {
        logout(username, null);
    }

    public void logout(String username, String sessionId) {
        if (sessions != null && sessionId != null) {
            sessions.revoke(username, sessionId);
            users.findByUsername(UsernameValidator.normalize(username)).ifPresent(user ->
                    record(user.getId(), "LOGOUT", "session: " + sessionId + " -> revoked (LOGOUT)"
                            + "; device: " + currentDeviceInfo()));
            return;
        }

        // Tương thích gọi cũ: client chưa mang mã phiên vẫn thu hồi theo tokenVersion.
        AppUser user = loadByUsername(username);
        user.setTokenVersion(version(user) + 1);
        user.setCurrentPasswordWrongCount(0);
        users.save(user);
        record(user.getId(), "LOGOUT", "tokenVersion: -> " + user.getTokenVersion()
                + "; device: " + currentDeviceInfo());
    }

    /** UC023: đổi mật khẩu khi đã đăng nhập; giữ phiên hiện tại qua token mới, thu hồi các phiên khác. */
    public AuthResponse changePassword(String username, ChangePasswordRequest request) {
        AppUser user = loadByUsername(username);
        // UC023: chuẩn hoá NFC mật khẩu hiện tại trước khi so khớp (dạng tổ hợp != dạng dựng sẵn).
        if (!passwordEncoder.matches(nfc(request.currentPassword()), user.getPassword())) {
            registerWrongCurrentPassword(user);
            throw new InvalidRequestException("Current password is incorrect");
        }
        if (passwordEncoder.matches(nfc(request.newPassword()), user.getPassword())) {
            throw new InvalidRequestException("New password must differ from the current password");
        }
        // UC023: mật khẩu nhập lại phải khớp khi được gửi (UI cũ không gửi thì bỏ qua để tương thích).
        if (request.confirmNewPassword() != null
                && !request.confirmNewPassword().equals(request.newPassword())) {
            throw new InvalidRequestException("New password confirmation does not match");
        }
        String password = PasswordPolicy.validate(request.newPassword(), user.getUsername(), user.getName());
        user.setPassword(passwordEncoder.encode(password));
        user.setMustChangePassword(false);
        user.setCurrentPasswordWrongCount(0);
        user.setTokenVersion(version(user) + 1);
        users.save(user);
        record(user.getId(), "CHANGE_PASSWORD", "tokenVersion: -> " + user.getTokenVersion());
        String sessionId = null;
        if (sessions != null) {
            sessions.revokeAll(user.getUsername());
            sessionId = sessions.open(user.getUsername(), currentDeviceInfo());
        }
        String token = tokens.createToken(user.getUsername(), user.getRoles(), version(user), false, sessionId);
        return new AuthResponse("Password changed successfully", token);
    }

    /** UC022 bước 2: đọc hồ sơ của chính tài khoản đang đăng nhập (mọi vai trò, kể cả USER). */
    public UserResponse getOwnProfile(String username) {
        return ResponseMappers.toUserResponse(loadByUsername(username));
    }

    /** UC022: tự sửa thông tin cá nhân của chính tài khoản; đổi/xoá email yêu cầu đúng mật khẩu hiện tại. */
    public UserResponse updateOwnProfile(String username, ProfileUpdateRequest request) {
        AppUser user = loadByUsername(username);
        // C2 (UC022): sửa hồ sơ cá nhân trên phiên bản tài khoản cũ phải tải lại.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(
                request.version(), user.getVersion(), "User account");
        String newEmail = request.email() == null ? user.getEmail()
                : ContactValidator.normalizeEmail(request.email());
        String newPhone = request.phoneNumber() == null ? user.getPhoneNumber()
                : ContactValidator.normalizeIndividualPhone(request.phoneNumber());
        // UC022: xoá email (chuỗi rỗng -> null) cũng là thay đổi, không bỏ qua xác thực mật khẩu.
        boolean emailChanged = !java.util.Objects.equals(newEmail, user.getEmail())
                && (newEmail == null || !newEmail.equalsIgnoreCase(user.getEmail() == null ? "" : user.getEmail()));
        boolean phoneChanged = !java.util.Objects.equals(newPhone, user.getPhoneNumber());
        if (!emailChanged && !phoneChanged) {
            throw new InvalidRequestException("No changes to save");
        }
        if (emailChanged) {
            if (request.currentPassword() == null
                    || !passwordEncoder.matches(nfc(request.currentPassword()), user.getPassword())) {
                registerWrongCurrentPassword(user);
                throw new InvalidRequestException("Current password is required to change email");
            }
            user.setCurrentPasswordWrongCount(0);
        }
        String oldPhone = user.getPhoneNumber();
        String oldEmail = user.getEmail();
        if (request.phoneNumber() != null) {
            user.setPhoneNumber(newPhone);
        }
        if (request.email() != null) {
            user.setEmail(newEmail);
        }
        AppUser saved = users.save(user);
        record(saved.getId(), "UPDATE_PROFILE",
                "phoneNumber: " + oldPhone + " -> " + saved.getPhoneNumber()
                        + "; email: " + oldEmail + " -> " + saved.getEmail());
        return ResponseMappers.toUserResponse(saved);
    }

    /**
     * Luồng khôi phục qua email cũ (ngoài SRS UC025 đã chốt BQT sinh mật khẩu bàn giao trực tiếp):
     * giữ lại để tương thích nhưng đã siết: mã lưu dạng băm SHA-256, hết hạn 15 phút,
     * tối đa 5 lần thử, mật khẩu mới theo BR-NV02-07, thu hồi mọi phiên sau đặt lại.
     */
    public AuthResponse forgotPassword(ForgotPasswordRequest request) {
        if (isBlank(request.username()) || isBlank(request.email())) {
            throw new UnauthenticatedException("Username or email is invalid");
        }
        String normalizedEmail = ContactValidator.normalizeEmail(request.email());
        AppUser user = users.findByUsername(UsernameValidator.normalize(request.username()))
                .filter(u -> u.getEmail() != null && normalizedEmail != null
                        && u.getEmail().equalsIgnoreCase(normalizedEmail))
                .orElseThrow(() -> new UnauthenticatedException("Username or email is invalid"));

        String code = UUID.randomUUID().toString().replace("-", "").substring(0, 16).toUpperCase();
        user.setResetCode(hashResetCode(code));
        user.setResetCodeExpiresAt(LocalDateTime.now().plusMinutes(15));
        user.setResetAttempts(0);
        users.save(user);

        String body = String.format(
                "Hello %s,\n\nYour reset code is: %s\n\nUse this code to reset your password.",
                user.getUsername(), code);
        mail.send(user.getEmail(), "Reset your password", body, false);
        return new AuthResponse("Reset code sent to your email", null);
    }

    public AuthResponse resetPassword(ResetPasswordRequest request) {
        if (isBlank(request.username())) {
            throw new UnauthenticatedException("Invalid username");
        }
        AppUser user = users.findByUsername(UsernameValidator.normalize(request.username()))
                .orElseThrow(() -> new UnauthenticatedException("Invalid username"));

        boolean expired = user.getResetCodeExpiresAt() != null
                && user.getResetCodeExpiresAt().isBefore(LocalDateTime.now());
        int attempts = user.getResetAttempts() == null ? 0 : user.getResetAttempts();
        if (user.getResetCode() == null || expired || attempts >= MAX_RESET_ATTEMPTS) {
            throw new UnauthenticatedException("Invalid or expired code");
        }
        if (!user.getResetCode().equals(hashResetCode(request.code() == null ? "" : request.code()))) {
            user.setResetAttempts(attempts + 1);
            users.save(user);
            throw new UnauthenticatedException("Invalid or expired code");
        }
        String password = PasswordPolicy.validate(request.newPassword(), user.getUsername(), user.getName());

        user.setPassword(passwordEncoder.encode(password));
        user.setResetCode(null);
        user.setResetCodeExpiresAt(null);
        user.setResetAttempts(0);
        user.setMustChangePassword(false);
        user.setPasswordInvalidated(false);
        user.setFailedLoginCount(0);
        user.setLockedUntil(null);
        user.setTokenVersion(version(user) + 1);
        users.save(user);
        record(user.getId(), "RESET_PASSWORD", "via: email-code");
        return new AuthResponse("Password has been reset successfully", null);
    }

    @Transactional(readOnly = true)
    public boolean validateToken(String token) {
        return tokens.isValid(token);
    }

    /** C3 (UC016): ghi vết đăng nhập thất bại trong giao dịch riêng; lỗi ghi vết không làm đổi kết quả xác thực. */
    private void recordLoginFailure(String entityId, AppUser user, String details) {
        if (history == null || entityId == null || entityId.isBlank()) {
            return;
        }
        try {
            history.recordActionInNewTransaction("AppUser", entityId, "LOGIN_FAILED", details);
        } catch (RuntimeException ex) {
            // Audit đường thất bại không được làm thay đổi thông báo xác thực (vẫn lỗi chung chung).
            log.warn("Failed to record failed-login audit for {}", entityId, ex);
        }
    }

    private String safeNormalized(String username) {
        if (isBlank(username)) {
            return null;
        }
        try {
            return UsernameValidator.normalize(username);
        } catch (RuntimeException ex) {
            return null;
        }
    }

    /** Đọc mã phiên từ JWT để UC017 chỉ thu hồi thiết bị hiện tại. */
    public String sessionIdOf(String token) {
        return tokens.sessionIdOf(token);
    }

    static String hashResetCode(String code) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(code.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private void registerFailedLogin(AppUser user, LocalDateTime now) {
        // C3 (UC016): bộ đếm sai liên tiếp phải trụ được khi login ném lỗi huỷ giao dịch bao quanh.
        inNewTransaction(() -> {
            int failed = (user.getFailedLoginCount() == null ? 0 : user.getFailedLoginCount()) + 1;
            user.setFailedLoginCount(failed);
            if (failed >= MAX_FAILED_LOGINS_BEFORE_INVALIDATION) {
                user.setPasswordInvalidated(true);
                user.setLockedUntil(null);
            } else if (failed >= 5) {
                user.setLockedUntil(now.plus(PasswordPolicy.lockoutWait(failed)));
            }
            users.save(user);
        });
    }

    /** Chạy một cập nhật ngắn trong giao dịch riêng khi có TransactionManager (prod/slice); unit test không có thì chạy thẳng. */
    private void inNewTransaction(Runnable action) {
        if (transactionManager == null) {
            action.run();
            return;
        }
        var status = transactionManager.getTransaction(
                new org.springframework.transaction.support.DefaultTransactionDefinition(
                        org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW));
        try {
            action.run();
            transactionManager.commit(status);
        } catch (RuntimeException ex) {
            transactionManager.rollback(status);
            throw ex;
        }
    }

    /** Sai mật khẩu hiện tại (UC022/UC023): chạm 5 lần liên tiếp trong phiên thì kết thúc phiên. */
    private void registerWrongCurrentPassword(AppUser user) {
        // C3: như bộ đếm đăng nhập sai — cập nhật trong giao dịch riêng để không bị huỷ theo luồng ném lỗi.
        inNewTransaction(() -> {
            int wrong = (user.getCurrentPasswordWrongCount() == null ? 0 : user.getCurrentPasswordWrongCount()) + 1;
            user.setCurrentPasswordWrongCount(wrong);
            if (wrong >= MAX_CURRENT_PASSWORD_WRONG) {
                user.setTokenVersion(version(user) + 1);
                user.setCurrentPasswordWrongCount(0);
            }
            users.save(user);
        });
    }

    private void checkRegistrationRateLimit(String sourceKey) {
        LocalDateTime now = LocalDateTime.now();
        var attempts = registrationAttempts.computeIfAbsent(sourceKey, k -> new CopyOnWriteArrayList<>());
        attempts.removeIf(t -> t.isBefore(now.minusHours(24)));
        long lastHour = attempts.stream().filter(t -> !t.isBefore(now.minusHours(1))).count();
        if (lastHour >= 5 || attempts.size() >= 10) {
            throw new InvalidRequestException("Too many registration attempts; please try again later");
        }
        attempts.add(now);
    }

    private AppUser loadByUsername(String username) {
        return users.findByUsername(UsernameValidator.normalize(username))
                .orElseThrow(() -> new UnauthenticatedException("Invalid username or password"));
    }

    private int version(AppUser user) {
        return user.getTokenVersion() == null ? 0 : user.getTokenVersion();
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    /** Chuẩn hoá NFC trước khi so khớp mật khẩu (UC016/UC022/UC023): dạng tổ hợp phải khớp dạng dựng sẵn đã lưu. */
    static String nfc(String value) {
        return value == null ? null : java.text.Normalizer.normalize(value, java.text.Normalizer.Form.NFC);
    }

    private static void requireText(String value, String message) {
        if (isBlank(value)) {
            throw new InvalidRequestException(message);
        }
    }
}
