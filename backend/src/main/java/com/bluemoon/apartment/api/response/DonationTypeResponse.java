package com.bluemoon.apartment.api.response;

import java.time.LocalDateTime;

public record DonationTypeResponse(Integer id, String name, String description, Boolean active,
                                   LocalDateTime createdAt) {
}
