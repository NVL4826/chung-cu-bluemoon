package com.bluemoon.apartment.application.bootstrap;

import com.bluemoon.apartment.common.security.PasswordPolicy;
import com.bluemoon.apartment.common.security.UsernameValidator;
import com.bluemoon.apartment.common.validation.ContactValidator;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.vocabulary.AccountSource;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Bootstrap tài khoản SUPER_ADMIN root lúc khởi động (kiểm tra deploy ban đầu, fail-fast như
 * JWT_SECRET): chỉ tạo khi DB chưa có SUPER_ADMIN nào và đủ ba biến môi trường
 * BOOTSTRAP_ADMIN_USERNAME / BOOTSTRAP_ADMIN_PASSWORD / BOOTSTRAP_ADMIN_EMAIL hợp lệ.
 * Đã có root thì bỏ qua hoàn toàn trước mọi kiểm tra env — khởi động lại không tạo trùng,
 * không ghi đè mật khẩu, kể cả khi env bootstrap đang để rác. Khi chưa có root mà env đặt
 * một phần, sai định dạng, trùng tài khoản sẵn có hoặc mật khẩu chưa đạt chính sách
 * (xem {@link PasswordPolicy}) thì dừng khởi động với thông báo nêu đúng biến cần sửa,
 * thay vì bỏ qua lặng khiến hệ thống không có root để đăng nhập. Không đặt biến nào cả thì
 * chỉ cảnh báo (ứng dụng vẫn chạy; root có thể được tạo bằng quy trình khác).
 */
@Component
public class SuperAdminBootstrapRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SuperAdminBootstrapRunner.class);

    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.bootstrap-admin.username:}")
    private String bootstrapUsername;

    @Value("${app.bootstrap-admin.password:}")
    private String bootstrapPassword;

    @Value("${app.bootstrap-admin.email:}")
    private String bootstrapEmail;

    public SuperAdminBootstrapRunner(AppUserRepository users, PasswordEncoder passwordEncoder) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (users.existsByRole(UserRole.SUPER_ADMIN)) {
            log.info("A SUPER_ADMIN account already exists; bootstrap skipped");
            return;
        }

        List<String> missing = new ArrayList<>();
        if (isBlank(bootstrapUsername)) {
            missing.add("BOOTSTRAP_ADMIN_USERNAME");
        }
        if (isBlank(bootstrapPassword)) {
            missing.add("BOOTSTRAP_ADMIN_PASSWORD");
        }
        if (isBlank(bootstrapEmail)) {
            missing.add("BOOTSTRAP_ADMIN_EMAIL");
        }
        if (missing.size() == 3) {
            log.warn("No SUPER_ADMIN account exists and BOOTSTRAP_ADMIN_* are not set; "
                    + "no root account will be created. Set all three to bootstrap the first super admin");
            return;
        }
        if (!missing.isEmpty()) {
            throw new IllegalStateException(
                    "Incomplete bootstrap configuration: set " + String.join(", ", missing)
                            + " (all three BOOTSTRAP_ADMIN_* vars are required while no SUPER_ADMIN exists)");
        }

        String username;
        try {
            username = UsernameValidator.validate(bootstrapUsername);
        } catch (RuntimeException ex) {
            throw new IllegalStateException("BOOTSTRAP_ADMIN_USERNAME is invalid: " + ex.getMessage(), ex);
        }
        String email;
        try {
            email = ContactValidator.normalizeEmail(bootstrapEmail);
        } catch (RuntimeException ex) {
            throw new IllegalStateException("BOOTSTRAP_ADMIN_EMAIL is invalid: " + ex.getMessage(), ex);
        }
        if (email == null) {
            throw new IllegalStateException("BOOTSTRAP_ADMIN_EMAIL is invalid: value is blank");
        }
        String validatedPassword;
        try {
            validatedPassword = PasswordPolicy.validate(bootstrapPassword, username, "Super Admin");
        } catch (RuntimeException ex) {
            throw new IllegalStateException(
                    "BOOTSTRAP_ADMIN_PASSWORD does not meet the password policy: " + ex.getMessage(), ex);
        }
        if (users.existsByUsername(username)) {
            throw new IllegalStateException(
                    "BOOTSTRAP_ADMIN_USERNAME is already in use by another account; "
                            + "fix BOOTSTRAP_ADMIN_* or remove them if that account should become the root");
        }
        if (users.existsByEmail(email)) {
            throw new IllegalStateException(
                    "BOOTSTRAP_ADMIN_EMAIL is already in use by another account; "
                            + "fix BOOTSTRAP_ADMIN_* or remove them if that account should become the root");
        }

        users.save(AppUser.builder()
                .id(UUID.randomUUID().toString())
                .username(username)
                .password(passwordEncoder.encode(validatedPassword))
                .email(email)
                .name("Super Admin")
                .roles(Set.of(UserRole.SUPER_ADMIN))
                .status(AccountStatus.ACTIVE)
                .source(AccountSource.ADMIN_CREATED)
                .mustChangePassword(true)
                .build());
        log.info("Bootstrap SUPER_ADMIN account '{}' created; password change required at first login", username);
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
