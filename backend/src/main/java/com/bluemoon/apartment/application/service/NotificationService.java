package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.SendNotificationRequest;
import com.bluemoon.apartment.api.response.NotificationResponse;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.validation.TextSearch;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Notification;
import com.bluemoon.apartment.domain.entity.NotificationRecipient;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.NotificationRecipientRepository;
import com.bluemoon.apartment.domain.repository.NotificationRepository;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.NotificationAudience;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Thông báo trong hệ thống (SRS NV06/UC051-053): gửi ngay khi lưu, phạm vi người nhận chụp tại
 * thời điểm gửi; không sửa nội dung, thu hồi có ghi vết và không lưu lý do; còn hiệu lực vô thời hạn.
 * Thông báo tự phát sinh khi NV05 tự huỷ đăng ký phương tiện chờ quá 30 ngày (BR-NV06-07).
 */
@Service
@Transactional
public class NotificationService {
    private final NotificationRepository notifications;
    private final NotificationRecipientRepository recipients;
    private final HouseholdRepository households;
    private final FeeBatchRepository feeBatches;
    private final AppUserRepository users;
    private final AccountScope accountScope;
    private final HistoryRecordService history;

    public NotificationService(NotificationRepository notifications,
                               NotificationRecipientRepository recipients,
                               HouseholdRepository households,
                               FeeBatchRepository feeBatches,
                               AppUserRepository users,
                               AccountScope accountScope,
                               HistoryRecordService history) {
        this.notifications = notifications;
        this.recipients = recipients;
        this.households = households;
        this.feeBatches = feeBatches;
        this.users = users;
        this.accountScope = accountScope;
        this.history = history;
    }

    /** UC052: kiểm tra, lưu và gửi ngay; người nhận đúng phạm vi chụp tại thời điểm gửi. */
    public NotificationResponse send(SendNotificationRequest request) {
        String title = trim(request.title(), "Title", 200);
        String content = trim(request.content(), "Content", 5000);
        if (request.audience() == null) {
            throw new InvalidRequestException("Audience is required");
        }
        Household household = null;
        List<String> usernames;
        if (request.audience() == NotificationAudience.HOUSEHOLD) {
            if (request.householdId() == null) {
                throw new InvalidRequestException("Household is required for a household notification");
            }
            household = households.findById(request.householdId())
                    .orElseThrow(() -> new EntityNotFoundException(
                            "Household not found with id: " + request.householdId()));
            if (household.getStatus() == HouseholdStatus.ENDED) {
                throw new InvalidRequestException("Household is no longer active");
            }
            usernames = users.findAllByResidentHouseholdIdAndStatus(household.getId(), AccountStatus.ACTIVE)
                    .stream().map(u -> u.getUsername()).toList();
        } else {
            // UC051: phạm vi toàn thể chỉ chụp tài khoản Cư dân (vai trò USER) đang hoạt động,
            // không chụp cả tài khoản Ban quản trị/hệ thống.
            usernames = users.findAllByStatus(AccountStatus.ACTIVE).stream()
                    .filter(u -> u.getRoles() != null && u.getRoles().contains(UserRole.USER))
                    .map(u -> u.getUsername()).toList();
        }
        FeeBatch feeBatch = null;
        if (request.feeBatchId() != null) {
            feeBatch = feeBatches.findById(request.feeBatchId())
                    .orElseThrow(() -> new EntityNotFoundException(
                            "Fee batch not found with id: " + request.feeBatchId()));
            if (feeBatch.getStatus() != FeeBatchStatus.ISSUED
                    && feeBatch.getStatus() != FeeBatchStatus.CLOSED) {
                throw new InvalidRequestException("Referenced fee batch must be issued or closed");
            }
        }
        Notification saved = notifications.save(Notification.builder()
                .title(title)
                .content(content)
                .audience(request.audience())
                .household(household)
                .feeBatch(feeBatch)
                .active(true)
                .systemGenerated(false)
                .createdBy(CurrentUser.currentUsername())
                .build());
        for (String username : usernames) {
            recipients.save(NotificationRecipient.builder().notification(saved).username(username).build());
        }
        history.recordAction("Notification", saved.getId(), "SEND");
        return toResponse(saved);
    }

    /** UC053: thu hồi thông báo còn hiệu lực, bất kể nguồn phát sinh; không nhập/lưu lý do. */
    public NotificationResponse retract(Integer id) {
        Notification notification = load(id);
        if (!Boolean.TRUE.equals(notification.getActive())) {
            throw new InvalidRequestException("Notification has already been retracted");
        }
        notification.setActive(false);
        notification.setRetractedAt(LocalDateTime.now());
        notification.setRetractedBy(CurrentUser.currentUsername());
        notifications.save(notification);
        history.recordAction("Notification", id, "RETRACT",
                "active: true -> false; retractedBy: -> " + notification.getRetractedBy());
        return toResponse(notification);
    }

    /** UC051 kênh Ban quản trị: mọi thông báo đã gửi, kể cả đã thu hồi và tự phát sinh. */
    @Transactional(readOnly = true)
    public List<NotificationResponse> listForAdmin(NotificationAudience audience, Boolean active) {
        return listForAdmin(audience, active, null, null, null, null);
    }

    public List<NotificationResponse> listForAdmin(NotificationAudience audience, Boolean active,
                                                   String title, LocalDateTime from, LocalDateTime to) {
        return listForAdmin(audience, active, title, from, to, null);
    }

    /**
     * UC051 kênh Ban quản trị: thêm lọc tiêu đề chứa chuỗi và khoảng thời gian gửi
     * (đến trước từ bị từ chối, không truy vấn), ngoài phạm vi người nhận và trạng thái hiệu lực.
     */
    @Transactional(readOnly = true)
    public List<NotificationResponse> listForAdmin(NotificationAudience audience, Boolean active,
                                                   String title, LocalDateTime from, LocalDateTime to,
                                                   Integer householdId) {
        requireValidRange(from, to);
        return notifications.findAllByOrderBySentAtDesc().stream()
                .filter(n -> audience == null || n.getAudience() == audience)
                .filter(n -> active == null || active.equals(n.getActive()))
                .filter(n -> householdId == null || (n.getHousehold() != null
                        && householdId.equals(n.getHousehold().getId())))
                .filter(n -> TextSearch.containsIgnoreCase(n.getTitle(), title))
                .filter(n -> from == null || (n.getSentAt() != null && !n.getSentAt().isBefore(from)))
                .filter(n -> to == null || (n.getSentAt() != null && !n.getSentAt().isAfter(to)))
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public NotificationResponse getForAdmin(Integer id) {
        return toResponse(load(id));
    }

    /** UC051 kênh cư dân: chỉ thông báo còn hiệu lực đã chụp đúng tài khoản tại thời điểm gửi. */
    @Transactional(readOnly = true)
    public List<NotificationResponse> listForResident() {
        return listForResident(null, null, null);
    }

    /** UC051 kênh cư dân: thêm lọc tiêu đề chứa chuỗi và khoảng thời gian gửi, giữ nguyên phạm vi người nhận. */
    @Transactional(readOnly = true)
    public List<NotificationResponse> listForResident(String title, LocalDateTime from, LocalDateTime to) {
        requireValidRange(from, to);
        String username = accountScope.requireUsername();
        return recipients.findAllByUsernameAndNotificationActiveTrueOrderByNotificationSentAtDesc(username)
                .stream()
                .filter(r -> TextSearch.containsIgnoreCase(r.getNotification().getTitle(), title))
                .filter(r -> from == null || (r.getNotification().getSentAt() != null
                        && !r.getNotification().getSentAt().isBefore(from)))
                .filter(r -> to == null || (r.getNotification().getSentAt() != null
                        && !r.getNotification().getSentAt().isAfter(to)))
                .map(r -> toResponse(r.getNotification())).toList();
    }

    private static void requireValidRange(LocalDateTime from, LocalDateTime to) {
        if (from != null && to != null && to.isBefore(from)) {
            throw new InvalidRequestException("Sent to must not be before sent from");
        }
    }

    @Transactional(readOnly = true)
    public NotificationResponse getForResident(Integer id) {
        String username = accountScope.requireUsername();
        Notification notification = load(id);
        if (!Boolean.TRUE.equals(notification.getActive())
                || !recipients.existsByNotificationIdAndUsername(id, username)) {
            throw new EntityNotFoundException("Notification not found with id: " + id);
        }
        return toResponse(notification);
    }

    /**
     * BR-NV06-07: thông báo hệ thống khi NV05 tự huỷ đăng ký chờ xác minh quá 30 ngày; chỉ tài khoản
     * đang hoạt động thuộc hộ tại thời điểm phát sinh xem được, vẫn thu hồi được như thông báo thường.
     */
    public NotificationResponse notifyVehicleAutoCancelled(Vehicle vehicle) {
        Household household = vehicle.getHousehold();
        Notification saved = notifications.save(Notification.builder()
                .title("Tự huỷ đăng ký trông giữ phương tiện quá hạn xác minh")
                .content("Đăng ký phương tiện biển số " + vehicle.getLicensePlate()
                        + " đã bị tự huỷ vì quá 30 ngày chưa được xác minh. Biển số đã được giải phóng;"
                        + " quý hộ có thể đăng ký lại nếu cần.")
                .audience(NotificationAudience.HOUSEHOLD)
                .household(household)
                .active(true)
                .systemGenerated(true)
                .sourceEvent("vehicle-registration:" + vehicle.getId())
                .createdBy("system")
                .build());
        if (household != null) {
            for (var user : users.findAllByResidentHouseholdIdAndStatus(household.getId(), AccountStatus.ACTIVE)) {
                recipients.save(NotificationRecipient.builder().notification(saved)
                        .username(user.getUsername()).build());
            }
        }
        history.recordAction("Notification", saved.getId(), "SYSTEM_SEND");
        return toResponse(saved);
    }

    private Notification load(Integer id) {
        return notifications.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Notification not found with id: " + id));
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

    private NotificationResponse toResponse(Notification n) {
        return new NotificationResponse(n.getId(), n.getTitle(), n.getContent(), n.getAudience(),
                n.getHousehold() == null ? null : n.getHousehold().getId(),
                householdLabel(n.getHousehold()),
                n.getFeeBatch() == null ? null : n.getFeeBatch().getId(),
                n.getFeeBatch() == null ? null : n.getFeeBatch().getName(),
                n.getActive(), n.getSystemGenerated(), n.getSourceEvent(), n.getCreatedBy(), n.getSentAt(),
                n.getRetractedAt(), n.getRetractedBy());
    }

    static String householdLabel(Household household) {
        if (household == null) {
            return null;
        }
        String apartment = household.getApartmentNumber() == null ? "" : household.getApartmentNumber();
        String owner = household.getOwnerName() == null ? "" : household.getOwnerName();
        if (apartment.isBlank()) {
            return owner;
        }
        return owner.isBlank() ? apartment : apartment + " - " + owner;
    }
}
