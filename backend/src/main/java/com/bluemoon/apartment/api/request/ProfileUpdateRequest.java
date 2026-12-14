package com.bluemoon.apartment.api.request;

public record ProfileUpdateRequest(String phoneNumber, String email, String currentPassword) {
}
