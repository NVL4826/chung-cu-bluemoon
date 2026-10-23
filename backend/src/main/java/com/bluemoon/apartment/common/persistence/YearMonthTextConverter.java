package com.bluemoon.apartment.common.persistence;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import java.time.YearMonth;
import java.time.format.DateTimeFormatter;

/** Stores a {@link YearMonth} as a yyyy-MM string column. */
@Converter(autoApply = true)
public class YearMonthTextConverter implements AttributeConverter<YearMonth, String> {
    private static final DateTimeFormatter FORMAT = DateTimeFormatter.ofPattern("yyyy-MM");

    @Override
    public String convertToDatabaseColumn(YearMonth value) {
        return value == null ? null : FORMAT.format(value);
    }

    @Override
    public YearMonth convertToEntityAttribute(String column) {
        return column == null ? null : YearMonth.parse(column, FORMAT);
    }
}
