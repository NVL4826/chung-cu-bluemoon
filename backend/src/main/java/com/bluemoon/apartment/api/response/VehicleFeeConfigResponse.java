package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.TicketType;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;

public record VehicleFeeConfigResponse(
        Integer id, VehicleType vehicleType, TicketType ticketType, Double price) {
}
