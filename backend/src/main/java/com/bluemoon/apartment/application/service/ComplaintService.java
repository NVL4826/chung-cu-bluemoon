package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.CreateComplaintRequest;
import com.bluemoon.apartment.api.request.ProcessComplaintRequest;
import com.bluemoon.apartment.api.response.ComplaintResponse;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.validation.TextSearch;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Complaint;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.repository.ComplaintRepository;
import com.bluemoon.apartment.domain.vocabulary.ComplaintStatus;
import com.bluemoon.apartment.domain.vocabulary.ComplaintType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Khiếu nại/đề xuất (SRS NV06/UC054-056): gửi theo hộ suy từ tài khoản đang đăng nhập, ba trạng thái
 * chưa tiếp nhận → đã tiếp nhận → đã xử lý kèm phản hồi bắt buộc; không sửa nội dung/phản hồi đã lưu.
 */
@Service
@Transactional
public class ComplaintService {
    private final ComplaintRepository complaints;
    private final AccountScope accountScope;
    private final HistoryRecordService history;

    public ComplaintService(ComplaintRepository complaints, AccountScope accountScope,
                            HistoryRecordService history) {
        this.complaints = complaints;
        this.accountScope = accountScope;
        this.history = history;
    }

    /** UC054: mọi tài khoản cư dân thuộc hộ còn sinh sống gửi được nhân danh hộ. */
    public ComplaintResponse submit(CreateComplaintRequest request) {
        if (request.type() == null) {
            throw new InvalidRequestException("Complaint type is required");
        }
        String title = trim(request.title(), "Title", 200);
        String content = trim(request.content(), "Content", 5000);
        AppUser account = accountScope.requireAccount();
        Household household = accountScope.requireHousehold();
        Complaint complaint = complaints.save(Complaint.builder()
                .household(household)
                .type(request.type())
                .title(title)
                .content(content)
                .status(ComplaintStatus.NOT_RECEIVED)
                .submittedAt(LocalDateTime.now())
                .submittedBy(account.getUsername())
                .build());
        history.recordAction("Complaint", complaint.getId(), "SUBMIT");
        return toResponse(complaint);
    }

    /** UC055 kênh Ban quản trị: mọi khiếu nại/đề xuất, lọc tùy chọn theo trạng thái/loại. */
    @Transactional(readOnly = true)
    public List<ComplaintResponse> listForAdmin(ComplaintStatus status, ComplaintType type) {
        return listForAdmin(status, type, null, null, null, null, null);
    }

    /**
     * UC055 kênh Ban quản trị: thêm lọc tiêu đề chứa chuỗi, khoảng thời gian gửi
     * (đến trước từ bị từ chối, không truy vấn) và hộ gửi theo số căn/chủ hộ.
     */
    @Transactional(readOnly = true)
    public List<ComplaintResponse> listForAdmin(ComplaintStatus status, ComplaintType type,
                                                String title, LocalDateTime from, LocalDateTime to,
                                                String apartmentNumber, String headName) {
        requireValidRange(from, to);
        String apartmentFilter = TextSearch.trimToNull(apartmentNumber);
        List<Complaint> source = status == null
                ? complaints.findAllByOrderBySubmittedAtDesc()
                : complaints.findAllByStatusOrderBySubmittedAtDesc(status);
        return source.stream()
                .filter(c -> type == null || c.getType() == type)
                .filter(c -> TextSearch.containsIgnoreCase(c.getTitle(), title))
                .filter(c -> from == null || (c.getSubmittedAt() != null && !c.getSubmittedAt().isBefore(from)))
                .filter(c -> to == null || (c.getSubmittedAt() != null && !c.getSubmittedAt().isAfter(to)))
                .filter(c -> apartmentFilter == null || (c.getHousehold() != null
                        && apartmentFilter.equalsIgnoreCase(
                                c.getHousehold().getApartmentNumber() == null ? ""
                                        : c.getHousehold().getApartmentNumber().trim())))
                .filter(c -> TextSearch.containsNormalized(
                        c.getHousehold() == null ? null : c.getHousehold().getOwnerName(), headName))
                .map(this::toResponse)
                .toList();
    }

    /** UC055 kênh cư dân: phạm vi hộ tính tại thời điểm tra cứu (khác ảnh chụp của thông báo). */
    @Transactional(readOnly = true)
    public List<ComplaintResponse> listForResident() {
        return listForResident(null, null, null);
    }

    /** UC055 kênh cư dân: thêm lọc tiêu đề chứa chuỗi và khoảng thời gian gửi trong phạm vi hộ hiện tại. */
    @Transactional(readOnly = true)
    public List<ComplaintResponse> listForResident(String title, LocalDateTime from, LocalDateTime to) {
        return listForResident(title, from, to, null, null);
    }

    /** UC055: kênh cư dân lọc đủ loại/trạng thái như BQT, chỉ thu hẹp phạm vi dữ liệu theo hộ. */
    @Transactional(readOnly = true)
    public List<ComplaintResponse> listForResident(String title, LocalDateTime from, LocalDateTime to,
                                                   String type, String status) {
        requireValidRange(from, to);
        Household household = accountScope.requireHousehold();
        return complaints.findAllByHouseholdIdOrderBySubmittedAtDesc(household.getId()).stream()
                .filter(c -> TextSearch.containsIgnoreCase(c.getTitle(), title))
                .filter(c -> type == null || type.isBlank() || c.getType() != null && c.getType().name().equalsIgnoreCase(type))
                .filter(c -> status == null || status.isBlank() || c.getStatus() != null && c.getStatus().name().equalsIgnoreCase(status))
                .filter(c -> from == null || (c.getSubmittedAt() != null && !c.getSubmittedAt().isBefore(from)))
                .filter(c -> to == null || (c.getSubmittedAt() != null && !c.getSubmittedAt().isAfter(to)))
                .map(this::toResponse)
                .toList();
    }

    private static void requireValidRange(LocalDateTime from, LocalDateTime to) {
        if (from != null && to != null && to.isBefore(from)) {
            throw new InvalidRequestException("Submitted to must not be before submitted from");
        }
    }

    @Transactional(readOnly = true)
    public ComplaintResponse getForAdmin(Integer id) {
        return toResponse(load(id));
    }

    @Transactional(readOnly = true)
    public ComplaintResponse getForResident(Integer id) {
        Household household = accountScope.requireHousehold();
        Complaint complaint = load(id);
        if (!complaint.getHousehold().getId().equals(household.getId())) {
            throw new EntityNotFoundException("Complaint not found with id: " + id);
        }
        return toResponse(complaint);
    }

    /** UC056 bước tiếp nhận: chỉ khi còn chưa tiếp nhận; giữ nguyên ở lần xử lý sau. */
    public ComplaintResponse receive(Integer id) {
        Complaint complaint = load(id);
        if (complaint.getStatus() != ComplaintStatus.NOT_RECEIVED) {
            throw new InvalidRequestException("Only a complaint not yet received can be received");
        }
        complaint.setStatus(ComplaintStatus.RECEIVED);
        complaint.setReceivedAt(LocalDateTime.now());
        complaint.setReceivedBy(CurrentUser.currentUsername());
        complaints.save(complaint);
        history.recordAction("Complaint", id, "RECEIVE",
                "status: NOT_RECEIVED -> RECEIVED; receivedBy: -> " + complaint.getReceivedBy());
        return toResponse(complaint);
    }

    /** UC056 bước xử lý: chỉ khi đã tiếp nhận, phản hồi bắt buộc ≤5000, lưu một lần và khóa cứng. */
    public ComplaintResponse process(Integer id, ProcessComplaintRequest request) {
        Complaint complaint = load(id);
        if (complaint.getStatus() != ComplaintStatus.RECEIVED) {
            throw new InvalidRequestException("Only a received complaint can be processed");
        }
        String response = trim(request == null ? null : request.response(), "Response", 5000);
        complaint.setStatus(ComplaintStatus.PROCESSED);
        complaint.setProcessedAt(LocalDateTime.now());
        complaint.setProcessedBy(CurrentUser.currentUsername());
        complaint.setResponse(response);
        complaints.save(complaint);
        history.recordAction("Complaint", id, "PROCESS",
                "status: RECEIVED -> PROCESSED; response: -> " + response);
        return toResponse(complaint);
    }

    private Complaint load(Integer id) {
        return complaints.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Complaint not found with id: " + id));
    }

    private String trim(String raw, String field, int max) {
        if (raw == null || raw.trim().isEmpty()) {
            throw new InvalidRequestException(field + " is required");
        }
        String value = raw.trim();
        if (value.length() > max) {
            throw new InvalidRequestException(field + " must not exceed " + max + " characters");
        }
        return value;
    }

    private ComplaintResponse toResponse(Complaint c) {
        return new ComplaintResponse(c.getId(), c.getHousehold().getId(),
                NotificationService.householdLabel(c.getHousehold()), c.getType(), c.getTitle(), c.getContent(),
                c.getStatus(), c.getSubmittedAt(), c.getSubmittedBy(), c.getReceivedAt(), c.getReceivedBy(),
                c.getProcessedAt(), c.getProcessedBy(), c.getResponse());
    }
}
