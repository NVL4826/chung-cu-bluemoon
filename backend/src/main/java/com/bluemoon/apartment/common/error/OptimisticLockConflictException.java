package com.bluemoon.apartment.common.error;

import org.springframework.http.HttpStatus;

/** C2 (mục 5.2): dữ liệu đã bị thay đổi bởi người dùng khác — tải lại rồi thử lại (HTTP 409). */
public class OptimisticLockConflictException extends AppException {
    public OptimisticLockConflictException(String message) {
        super(message, HttpStatus.CONFLICT);
    }
}
