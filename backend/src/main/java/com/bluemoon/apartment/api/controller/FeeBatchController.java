package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.CreateFeeBatchRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.FeeBatchPreviewResponse;
import com.bluemoon.apartment.api.response.FeeBatchResponse;
import com.bluemoon.apartment.application.service.FeeBatchService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/fee-batches")
@PreAuthorize("hasRole('ADMIN')")
public class FeeBatchController {
    private final FeeBatchService batches;

    public FeeBatchController(FeeBatchService batches) {
        this.batches = batches;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<FeeBatchResponse>> createDraft(@Valid @RequestBody CreateFeeBatchRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Fee batch created successfully", batches.createDraft(request)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<FeeBatchResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee batch retrieved successfully", batches.getById(id)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<FeeBatchResponse>>> list() {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee batches retrieved successfully", batches.list()));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<FeeBatchResponse>> updateDraft(@PathVariable Integer id,
                                                                     @Valid @RequestBody CreateFeeBatchRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee batch updated successfully", batches.updateDraft(id, request)));
    }

    @GetMapping("/{id}/preview")
    public ResponseEntity<ApiResponse<FeeBatchPreviewResponse>> preview(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee batch preview retrieved successfully", batches.preview(id)));
    }

    @PostMapping("/{id}/issue")
    public ResponseEntity<ApiResponse<FeeBatchResponse>> issue(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee batch issued successfully", batches.issue(id)));
    }

    @PostMapping("/{id}/close")
    public ResponseEntity<ApiResponse<FeeBatchResponse>> close(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee batch closed successfully", batches.close(id)));
    }

    @PostMapping("/{id}/cancel-draft")
    public ResponseEntity<ApiResponse<FeeBatchResponse>> cancelDraft(@PathVariable Integer id) {
        return ResponseEntity.ok(new ApiResponse<>(true, "Fee batch draft cancelled successfully", batches.cancelDraft(id)));
    }

    @PostMapping("/{id}/replace")
    public ResponseEntity<ApiResponse<FeeBatchResponse>> replace(@PathVariable Integer id) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse<>(true, "Fee batch replacement created successfully", batches.replace(id)));
    }
}
