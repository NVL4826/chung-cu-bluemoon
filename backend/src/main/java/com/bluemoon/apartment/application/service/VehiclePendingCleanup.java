package com.bluemoon.apartment.application.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Dọn đăng ký phương tiện chờ xác minh quá 30 ngày (SRS NV05); thông báo NV06 nối ở đợt sau. */
@Slf4j
@Component
public class VehiclePendingCleanup {
    private final VehicleService vehicles;

    public VehiclePendingCleanup(VehicleService vehicles) {
        this.vehicles = vehicles;
    }

    @Scheduled(cron = "0 0 2 * * *")
    public void cleanupExpiredPendingVehicles() {
        int cancelled = vehicles.autoCancelExpiredPending();
        if (cancelled > 0) {
            log.info("Auto-cancelled {} pending vehicle registrations after 30 days", cancelled);
        }
    }
}
