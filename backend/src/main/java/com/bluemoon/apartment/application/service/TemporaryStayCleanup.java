package com.bluemoon.apartment.application.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** C3 (UC009 mục 5.3): job nền tự kết thúc đợt tạm trú/tạm vắng đã quá hạn dự kiến. */
@Slf4j
@Component
public class TemporaryStayCleanup {
    private final PopulationChangeService populationChanges;

    public TemporaryStayCleanup(PopulationChangeService populationChanges) {
        this.populationChanges = populationChanges;
    }

    @Scheduled(cron = "0 0 3 * * *")
    public void autoEndExpiredTemporaryStays() {
        var ended = populationChanges.autoEndExpiredTemporary();
        if (!ended.isEmpty()) {
            log.info("Auto-ended {} expired temporary stays", ended.size());
        }
    }
}
