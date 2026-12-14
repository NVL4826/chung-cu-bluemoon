package com.bluemoon.apartment.common.error;

import java.util.Objects;

/**
 * C2 (mục 5.2): kiểm phiên bản lạc quan ở tầng service. Phiên bản mong đợi chỉ kiểm khi client
 * gửi kèm (expectedVersion != null) và bản ghi đã có phiên bản (bản ghi mới/mock có thể null);
 * xung đột ở tầng flush do @Version đảm nhiệm thêm một lớp qua ApiErrorHandler.
 */
public final class VersionChecks {
    private VersionChecks() {
    }

    public static void requireCurrent(Integer expectedVersion, Integer actualVersion, String entityLabel) {
        if (expectedVersion != null && actualVersion != null
                && !Objects.equals(expectedVersion, actualVersion)) {
            throw new OptimisticLockConflictException(entityLabel
                    + " was changed by another user; reload it and try again");
        }
    }
}
