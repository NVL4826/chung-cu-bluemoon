package com.bluemoon.apartment.api.request;

/** UC008 luồng chính: chỉ sửa số điện thoại và email liên lạc riêng của hộ. */
public record UpdateHouseholdContactRequest(String phoneNumber, String email, Integer version) {

    public UpdateHouseholdContactRequest(String phoneNumber, String email) {
        this(phoneNumber, email, null);
    }
}
