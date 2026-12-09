package com.bluemoon.apartment.common.error;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class ApiErrorHandlerTest {
    private final ApiErrorHandler handler = new ApiErrorHandler();

    @Test
    void businessErrorKeepsItsStatusAndMessage() {
        var response = handler.onBusinessError(new EntityNotFoundException("missing household"));

        assertEquals(HttpStatus.NOT_FOUND, response.getStatusCode());
        assertEquals("missing household", response.getBody().message());
    }

    @Test
    void unauthenticatedIs401Not500() {
        var response = handler.onUnauthenticated(new UnauthenticatedException("bad token"));

        assertEquals(HttpStatus.UNAUTHORIZED, response.getStatusCode());
        assertEquals("bad token", response.getBody().message());
    }

    @Test
    void unexpectedErrorDoesNotLeakDetails() {
        var response = handler.onUnexpected(new IllegalStateException("db password=hunter2"));

        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals("An unexpected error occurred", response.getBody().message());
    }

    @Test
    void missingResourceIs404Not500() {
        var response = handler.onMissingResource(
                new org.springframework.web.servlet.resource.NoResourceFoundException(
                        org.springframework.http.HttpMethod.GET, "/nope", "/nope"));

        assertEquals(HttpStatus.NOT_FOUND, response.getStatusCode());
        assertEquals("Resource not found", response.getBody().message());
    }

    @Test
    void wrongMethodIs405Not500() {
        var response = handler.onMethodNotSupported(
                new org.springframework.web.HttpRequestMethodNotSupportedException("GET"));

        assertEquals(HttpStatus.METHOD_NOT_ALLOWED, response.getStatusCode());
    }

    @Test
    void concreteStatuses() {
        assertEquals(HttpStatus.BAD_REQUEST, new InvalidRequestException("x").getStatus());
        assertEquals(HttpStatus.CONFLICT, new DuplicateDataException("x").getStatus());
        assertEquals(HttpStatus.NOT_FOUND, new EntityNotFoundException("x").getStatus());
    }
}
