package com.bluemoon.apartment.common.error;

import org.springframework.http.HttpStatus;

/** 403: đã xác thực nhưng không đủ quyền cho thao tác này (ví dụ ADMIN thường tạo/thăng cấp admin). */
public class ForbiddenException extends AppException {
    public ForbiddenException(String message) {
        super(message, HttpStatus.FORBIDDEN);
    }
}
