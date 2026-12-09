package com.bluemoon.apartment.common.error;

import org.springframework.http.HttpStatus;

public class DuplicateDataException extends AppException {
    public DuplicateDataException(String message) {
        super(message, HttpStatus.CONFLICT);
    }
}
