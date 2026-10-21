package com.bluemoon.apartment.common.persistence;

import org.junit.jupiter.api.Test;

import java.time.YearMonth;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class YearMonthTextConverterTest {
    private final YearMonthTextConverter converter = new YearMonthTextConverter();

    @Test
    void roundTripsThroughText() {
        YearMonth value = YearMonth.of(2026, 12);
        assertEquals("2026-12", converter.convertToDatabaseColumn(value));
        assertEquals(value, converter.convertToEntityAttribute("2026-12"));
    }

    @Test
    void nullStaysNull() {
        assertNull(converter.convertToDatabaseColumn(null));
        assertNull(converter.convertToEntityAttribute(null));
    }
}
