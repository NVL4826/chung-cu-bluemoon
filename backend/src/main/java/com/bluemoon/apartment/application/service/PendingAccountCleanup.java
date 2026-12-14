package com.bluemoon.apartment.application.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** C3 (UC021 mục 5.3): job nền tự huỷ tài khoản tự đăng ký chờ kích hoạt quá 30 ngày. */
@Slf4j
@Component
public class PendingAccountCleanup {
    private final UserService users;

    public PendingAccountCleanup(UserService users) {
        this.users = users;
    }

    @Scheduled(cron = "0 0 4 * * *")
    public void autoCancelStalePendingRegistrations() {
        int cancelled = users.autoCancelStalePendingRegistrations();
        if (cancelled > 0) {
            log.info("Auto-cancelled {} stale pending self-registrations after 30 days", cancelled);
        }
    }
}
