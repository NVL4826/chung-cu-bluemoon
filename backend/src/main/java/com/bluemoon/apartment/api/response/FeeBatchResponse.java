package com.bluemoon.apartment.api.response;

import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.List;

public record FeeBatchResponse(
        Integer id,
        String name,
        String description,
        YearMonth period,
        LocalDate dueDate,
        FeeBatchStatus status,
        List<FeeBatchTypeResponse> types,
        Integer replacesBatchId,
        Integer replacedByBatchId,
        Double totalAmount,
        Double paidAmount,
        Double unpaidAmount,
        long householdCount,
        LocalDateTime issuedAt,
        LocalDateTime closedAt,
        LocalDateTime createdAt,
        // UC032: tổng chỉ có ý nghĩa khi đợt đã phát hành/đã đóng; đợt nháp hiển thị "chưa lập danh sách".
        boolean totalsAvailable,
        String replacesBatchName,
        String replacedByBatchName,
        Integer version) {

    public FeeBatchResponse(Integer id, String name, String description, YearMonth period, LocalDate dueDate,
                            FeeBatchStatus status, List<FeeBatchTypeResponse> types, Integer replacesBatchId,
                            Integer replacedByBatchId, Double totalAmount, Double paidAmount, Double unpaidAmount,
                            long householdCount, LocalDateTime issuedAt, LocalDateTime closedAt,
                            LocalDateTime createdAt) {
        this(id, name, description, period, dueDate, status, types, replacesBatchId, replacedByBatchId,
                totalAmount, paidAmount, unpaidAmount, householdCount, issuedAt, closedAt, createdAt,
                status == FeeBatchStatus.ISSUED || status == FeeBatchStatus.CLOSED, null, null, null);
    }
}
