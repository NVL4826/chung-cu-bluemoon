package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.HistoryRecordResponse;
import com.bluemoon.apartment.application.service.HistoryRecordService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/history")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class HistoryRecordController {
    private final HistoryRecordService history;

    public HistoryRecordController(HistoryRecordService history) {
        this.history = history;
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<HistoryRecordResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "History record retrieved successfully", history.getById(id)));
    }

    @GetMapping("/entity/{entityType}/{entityId}")
    public ResponseEntity<ApiResponse<List<HistoryRecordResponse>>> listByEntityAndId(
            @PathVariable String entityType, @PathVariable String entityId) {
        return ResponseEntity.ok(new ApiResponse<>(true, "History records retrieved successfully", history.listByEntityAndId(entityType, entityId)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Page<HistoryRecordResponse>>> listAll(Pageable pageable) {
        return ResponseEntity.ok(new ApiResponse<>(true, "History records retrieved successfully", history.listAll(pageable)));
    }

    @GetMapping("/entity-type/{entityType}")
    public ResponseEntity<ApiResponse<List<HistoryRecordResponse>>> listByEntityType(@PathVariable String entityType) {
        return ResponseEntity.ok(new ApiResponse<>(true, "History records retrieved successfully", history.listByEntityType(entityType)));
    }

    @GetMapping("/action-type/{actionType}")
    public ResponseEntity<ApiResponse<List<HistoryRecordResponse>>> listByActionType(@PathVariable String actionType) {
        return ResponseEntity.ok(new ApiResponse<>(true, "History records retrieved successfully", history.listByActionType(actionType)));
    }
}
