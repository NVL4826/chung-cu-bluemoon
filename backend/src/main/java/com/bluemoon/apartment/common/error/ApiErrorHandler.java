package com.bluemoon.apartment.common.error;

import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.util.LinkedHashMap;
import java.util.Map;

@Slf4j
@RestControllerAdvice
public class ApiErrorHandler {

    /** C2: xung đột phiên bản lạc quan ở tầng flush (JPA/Spring) cũng trả 409 như xung đột ở service. */
    @ExceptionHandler({jakarta.persistence.OptimisticLockException.class,
            org.springframework.dao.OptimisticLockingFailureException.class})
    public ResponseEntity<ErrorBody> onOptimisticLockConflict(Exception ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(new ErrorBody(
                "The record was changed by another user; reload it and try again"));
    }

    @ExceptionHandler(AppException.class)
    public ResponseEntity<ErrorBody> onBusinessError(AppException ex) {
        return ResponseEntity.status(ex.getStatus()).body(new ErrorBody(ex.getMessage()));
    }

    @ExceptionHandler(UnauthenticatedException.class)
    public ResponseEntity<ErrorBody> onUnauthenticated(UnauthenticatedException ex) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(new ErrorBody(ex.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> onInvalidInput(MethodArgumentNotValidException ex) {
        Map<String, String> violations = new LinkedHashMap<>();
        for (FieldError error : ex.getBindingResult().getFieldErrors()) {
            violations.put(error.getField(), error.getDefaultMessage());
        }
        return ResponseEntity.badRequest().body(violations);
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ErrorBody> onMethodNotSupported(HttpRequestMethodNotSupportedException ex) {
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED).body(new ErrorBody("Method not allowed"));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ErrorBody> onMissingResource(NoResourceFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ErrorBody("Resource not found"));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorBody> onUnexpected(Exception ex) {
        log.error("Unexpected failure", ex);
        return ResponseEntity.internalServerError()
                .body(new ErrorBody("An unexpected error occurred"));
    }
}
