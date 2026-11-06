package com.bluemoon.apartment.api.request;

import com.bluemoon.apartment.domain.vocabulary.TicketType;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;

public record VehicleFeeConfigRequest(VehicleType vehicleType, TicketType ticketType, Double price) {
}
