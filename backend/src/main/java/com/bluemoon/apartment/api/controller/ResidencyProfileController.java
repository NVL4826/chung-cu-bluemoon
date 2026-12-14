package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.api.response.ApiResponse;
import com.bluemoon.apartment.api.response.ResidencyProfile;
import com.bluemoon.apartment.application.service.ResidencyProfileService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;

/** SRS NV01/UC015: lập và kết xuất hồ sơ cư trú cho cơ quan chức năng (chỉ Ban quản trị). */
@RestController
@RequestMapping("/api/v1/residency-profiles")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class ResidencyProfileController {
    private final ResidencyProfileService profiles;

    public ResidencyProfileController(ResidencyProfileService profiles) {
        this.profiles = profiles;
    }

    public record ExportRequest(
            String scope,
            Integer apartmentId,
            Integer householdId,
            Integer residentId,
            LocalDate fromDate,
            LocalDate toDate,
            String agencyName,
            String documentNumber,
            Boolean includeContact,
            Boolean includeHouseholdContact,
            Boolean includeOwnerContact,
            Boolean includeRecordedBy,
            Boolean includeChangeReason,
            // C3 (UC015): CSV (bảng tính) hoặc PRINT (bản in); trống mặc định CSV.
            String format) {

        public ExportRequest(String scope, Integer apartmentId, Integer householdId, Integer residentId,
                             LocalDate fromDate, LocalDate toDate, String agencyName, String documentNumber,
                             Boolean includeContact, Boolean includeChangeReason) {
            this(scope, apartmentId, householdId, residentId, fromDate, toDate, agencyName, documentNumber,
                    includeContact, null, null, null, includeChangeReason, null);
        }
    }

    @GetMapping
    public ResponseEntity<ApiResponse<ResidencyProfile>> preview(
            @RequestParam String scope,
            @RequestParam(required = false) Integer apartmentId,
            @RequestParam(required = false) Integer householdId,
            @RequestParam(required = false) Integer residentId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) String agencyName,
            @RequestParam(required = false) String documentNumber,
            @RequestParam(defaultValue = "true") boolean includeContact,
            @RequestParam(required = false) Boolean includeHouseholdContact,
            @RequestParam(required = false) Boolean includeOwnerContact,
            @RequestParam(required = false) Boolean includeRecordedBy,
            @RequestParam(defaultValue = "false") boolean includeChangeReason,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return ResponseEntity.ok(ApiResponse.ok(profiles.build(scope, apartmentId, householdId, residentId,
                fromDate, toDate, agencyName, documentNumber, includeContact,
                includeHouseholdContact == null ? includeContact : includeHouseholdContact,
                includeOwnerContact == null ? includeContact : includeOwnerContact,
                includeChangeReason,
                includeRecordedBy == null ? includeContact : includeRecordedBy,
                page, size)));
    }

    @PostMapping("/export")
    public ResponseEntity<byte[]> export(@RequestBody ExportRequest request) {
        boolean includeContact = !Boolean.FALSE.equals(request.includeContact());
        ResidencyProfile profile = profiles.build(request.scope(), request.apartmentId(), request.householdId(),
                request.residentId(), request.fromDate(), request.toDate(), request.agencyName(),
                request.documentNumber(), includeContact,
                request.includeHouseholdContact() == null ? includeContact : request.includeHouseholdContact(),
                request.includeOwnerContact() == null ? includeContact : request.includeOwnerContact(),
                Boolean.TRUE.equals(request.includeChangeReason()),
                request.includeRecordedBy() == null ? includeContact : request.includeRecordedBy(), null, null);
        if ("PRINT".equalsIgnoreCase(request.format() == null ? "" : request.format().trim())) {
            byte[] text = profiles.exportPrint(profile, includeContact);
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"residency-profile.txt\"")
                    .contentType(new MediaType("text", "plain", StandardCharsets.UTF_8))
                    .body(text);
        }
        byte[] csv = profiles.exportCsv(profile, includeContact);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"residency-profile.csv\"")
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(csv);
    }
}
