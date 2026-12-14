package com.bluemoon.apartment.application.bootstrap;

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

import java.util.Set;
import java.util.UUID;

/**
 * Bootstrap tài khoản SUPER_ADMIN root lúc khởi động: chỉ tạo khi DB chưa có SUPER_ADMIN nào
 * và đủ biến môi trường BOOTSTRAP_ADMIN_USERNAME / BOOTSTRAP_ADMIN_PASSWORD /
 * BOOTSTRAP_ADMIN_EMAIL. Đã có root thì bỏ qua hoàn toàn — khởi động lại không tạo trùng,
 * không ghi đè mật khẩu. Mật khẩu tạo lần đầu phải đổi ngay (mustChangePassword) nên không
 * áp thêm chính sách độ dài ở đây; giá trị cấu hình sai định dạng thì bỏ qua kèm cảnh báo
 * thay vì làm ứng dụng không khởi động được.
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
        if (isBlank(bootstrapUsername) || isBlank(bootstrapPassword) || isBlank(bootstrapEmail)) {
            log.info("Bootstrap SUPER_ADMIN env vars are not fully set; bootstrap skipped");
            return;
        }

        String username;
        String email;
        try {
            username = UsernameValidator.validate(bootstrapUsername);
            email = ContactValidator.normalizeEmail(bootstrapEmail);
            if (email == null) {
                throw new IllegalArgumentException("BOOTSTRAP_ADMIN_EMAIL is not a valid email");
            }
        } catch (RuntimeException ex) {
            log.warn("Bootstrap SUPER_ADMIN not created: invalid configuration ({})", ex.getMessage());
            return;
        }
        if (users.existsByUsername(username) || users.existsByEmail(email)) {
            log.warn("Bootstrap SUPER_ADMIN not created: username or email already in use");
            return;
        }

        users.save(AppUser.builder()
                .id(UUID.randomUUID().toString())
                .username(username)
                .password(passwordEncoder.encode(bootstrapPassword))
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
