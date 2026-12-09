package com.bluemoon.apartment.common.error;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/** Base type for business errors that carry the HTTP status to return to the caller. */
@Getter
public class AppException extends RuntimeException {
    private final HttpStatus status;

    public AppException(String message, HttpStatus status) {
        super(message);
        this.status = status;
    }
}
