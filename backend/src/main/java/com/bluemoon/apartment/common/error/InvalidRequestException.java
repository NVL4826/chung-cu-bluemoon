package com.bluemoon.apartment.common.error;

import org.springframework.http.HttpStatus;

public class InvalidRequestException extends AppException {
    public InvalidRequestException(String message) {
        super(message, HttpStatus.BAD_REQUEST);
    }

    public InvalidRequestException(String message, Throwable cause) {
        super(message, HttpStatus.BAD_REQUEST);
        initCause(cause);
    }
}
