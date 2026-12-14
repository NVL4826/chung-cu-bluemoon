package com.bluemoon.apartment.application.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Dọn đăng ký phương tiện chờ xác minh quá 30 ngày (SRS NV05); thông báo NV06 nối ở đợt sau. */
@Slf4j
@Component
public class VehiclePendingCleanup {
    private final VehicleService vehicles;
    private final NotificationService notifications;

    public VehiclePendingCleanup(VehicleService vehicles, NotificationService notifications) {
        this.vehicles = vehicles;
        this.notifications = notifications;
    }

    @Scheduled(cron = "0 0 2 * * *")
    public void cleanupExpiredPendingVehicles() {
        var cancelled = vehicles.cancelExpiredPendingVehicles();
        cancelled.forEach(notifications::notifyVehicleAutoCancelled);
        if (!cancelled.isEmpty()) {
            log.info("Auto-cancelled {} pending vehicle registrations after 30 days", cancelled.size());
        }
    }
}
