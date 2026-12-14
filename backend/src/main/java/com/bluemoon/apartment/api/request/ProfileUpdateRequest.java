package com.bluemoon.apartment.api.request;

public record ProfileUpdateRequest(String phoneNumber, String email, String currentPassword, Integer version) {

    public ProfileUpdateRequest(String phoneNumber, String email, String currentPassword) {
        this(phoneNumber, email, currentPassword, null);
    }
}
