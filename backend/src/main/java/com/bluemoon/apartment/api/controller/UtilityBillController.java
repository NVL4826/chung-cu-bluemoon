package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.request.UtilityBillRequest;
import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.UtilityBillResponse;
import com.bluemoon.apartment.application.service.UtilityBillService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/utility-bills")
public class UtilityBillController {
    private final UtilityBillService bills;

    public UtilityBillController(UtilityBillService bills) {
        this.bills = bills;
    }

    @org.springframework.security.access.prepost.PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    @PostMapping
    public ResponseEntity<ApiResponse<UtilityBillResponse>> create(@Valid @RequestBody UtilityBillRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(bills.create(request)));
    }

    @org.springframework.security.access.prepost.PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<UtilityBillResponse>> update(@PathVariable Integer id,
                                                                   @Valid @RequestBody UtilityBillRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(bills.update(id, request)));
    }

    @org.springframework.security.access.prepost.PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Integer id) {
        bills.delete(id);
        return ResponseEntity.ok(ApiResponse.ok(null));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<UtilityBillResponse>> getById(@PathVariable Integer id) {
        return ResponseEntity.ok(ApiResponse.ok(bills.getById(id)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Page<UtilityBillResponse>>> listAll(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {
        return ResponseEntity.ok(ApiResponse.ok(bills.listAll(Paged.pageRequest(page, size, sortBy, direction))));
    }

    @GetMapping("/household/{householdId}")
    public ResponseEntity<ApiResponse<Page<UtilityBillResponse>>> listByHousehold(
            @PathVariable Integer householdId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {
        return ResponseEntity.ok(ApiResponse.ok(
                bills.listByHousehold(householdId, Paged.pageRequest(page, size, sortBy, direction))));
    }

    @GetMapping("/household/{householdId}/month/{monthYear}")
    public ResponseEntity<ApiResponse<Page<UtilityBillResponse>>> listByHouseholdAndMonth(
            @PathVariable Integer householdId,
            @PathVariable String monthYear,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {
        return ResponseEntity.ok(ApiResponse.ok(
                bills.listByHouseholdAndMonth(householdId, monthYear, Paged.pageRequest(page, size, sortBy, direction))));
    }

    @org.springframework.security.access.prepost.PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    @PatchMapping("/{id}/unmark-as-paid")
    public ResponseEntity<ApiResponse<UtilityBillResponse>> unmarkPaid(@PathVariable Integer id,
            @RequestBody(required = false) java.util.Map<String, String> body) {
        String reason = body == null ? null : body.get("reason");
        return ResponseEntity.ok(ApiResponse.ok(bills.unmarkPaid(id, reason)));
    }

    @org.springframework.security.access.prepost.PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
    @PatchMapping("/{id}/mark-as-paid")
    public ResponseEntity<ApiResponse<UtilityBillResponse>> markPaid(@PathVariable Integer id) {
        return ResponseEntity.ok(ApiResponse.ok(bills.markPaid(id)));
    }
}
