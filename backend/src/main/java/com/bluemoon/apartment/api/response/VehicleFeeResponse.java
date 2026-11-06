package com.bluemoon.apartment.api.response;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record VehicleFeeResponse(
        Integer id,
        Integer vehicleId,
        String monthYear,
        Double amount,
        Boolean isPaid,
        LocalDate paidDate,
        String paidBy,
        String collectedBy,
        String createdBy,
        LocalDateTime createdAt,
        String ticketType,
        String validFrom,
        String validTo,
        String day) {
}
