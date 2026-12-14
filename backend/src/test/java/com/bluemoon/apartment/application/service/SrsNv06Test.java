package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.CreateComplaintRequest;
import com.bluemoon.apartment.api.request.ProcessComplaintRequest;
import com.bluemoon.apartment.api.request.SendNotificationRequest;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Complaint;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Notification;
import com.bluemoon.apartment.domain.entity.NotificationRecipient;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.repository.ComplaintRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.NotificationRecipientRepository;
import com.bluemoon.apartment.domain.repository.NotificationRepository;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.vocabulary.ComplaintStatus;
import com.bluemoon.apartment.domain.vocabulary.ComplaintType;
import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.NotificationAudience;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Đối chiếu SRS NV06: UC051-053 thông báo (phạm vi chụp khi gửi, thu hồi) và UC054-056 khiếu nại. */
class SrsNv06Test {

    private static class Fixture {
        final List<Notification> notifications = new ArrayList<>();
        final List<NotificationRecipient> recipients = new ArrayList<>();
        final List<Complaint> complaints = new ArrayList<>();
        final AtomicInteger ids = new AtomicInteger(200);

        final Household household = Household.builder().id(1).householdCode("HH01")
                .apartmentNumber("101").ownerName("Nguyen Van A").build();
        final Household endedHousehold = Household.builder().id(2).householdCode("HH02")
                .status(HouseholdStatus.ENDED).build();
        final Household otherHousehold = Household.builder().id(3).householdCode("HH03")
                .apartmentNumber("303").ownerName("Tran Thi B").build();

        final Resident resident1 = Resident.builder().id(50).household(household).fullName("A").build();
        final Resident resident3 = Resident.builder().id(60).household(otherHousehold).fullName("C").build();
        final AppUser user1 = AppUser.builder().id("u1").username("resident1").resident(resident1)
                .roles(Set.of(UserRole.USER)).status(AccountStatus.ACTIVE).build();
        final AppUser user1b = AppUser.builder().id("u1b").username("resident1b").resident(
                Resident.builder().id(51).household(household).build())
                .roles(Set.of(UserRole.USER)).status(AccountStatus.ACTIVE).build();
        final AppUser user3 = AppUser.builder().id("u3").username("resident3").resident(resident3)
                .roles(Set.of(UserRole.USER)).status(AccountStatus.ACTIVE).build();
        final AppUser admin = AppUser.builder().id("u0").username("admin")
                .roles(Set.of(UserRole.ADMIN)).status(AccountStatus.ACTIVE).build();
        final AppUser inactive = AppUser.builder().id("u9").username("pending").resident(
                Resident.builder().id(52).household(household).build())
                .status(AccountStatus.PENDING_ACTIVATION).build();

        final List<AppUser> accounts = new ArrayList<>(List.of(user1, user1b, user3, inactive, admin));

        final FeeBatch issuedBatch = FeeBatch.builder().id(10).name("T12/2026")
                .status(FeeBatchStatus.ISSUED).build();
        final FeeBatch draftBatch = FeeBatch.builder().id(11).name("T01/2027")
                .status(FeeBatchStatus.DRAFT).build();

        final NotificationService notificationsService;
        final ComplaintService complaintService;
        final ResidencyService residencyMock;

        Fixture() {
            NotificationRepository notificationRepo = mock(NotificationRepository.class);
            when(notificationRepo.save(any())).thenAnswer(inv -> {
                Notification n = inv.getArgument(0);
                if (n.getId() == null) n.setId(ids.incrementAndGet());
                if (!notifications.contains(n)) notifications.add(n);
                return n;
            });
            when(notificationRepo.findById(any())).thenAnswer(inv -> notifications.stream()
                    .filter(n -> n.getId().equals(inv.getArgument(0))).findFirst());
            when(notificationRepo.findAllByOrderBySentAtDesc()).thenAnswer(inv -> notifications);

            NotificationRecipientRepository recipientRepo = mock(NotificationRecipientRepository.class);
            when(recipientRepo.save(any())).thenAnswer(inv -> {
                NotificationRecipient r = inv.getArgument(0);
                if (r.getId() == null) r.setId(ids.incrementAndGet());
                recipients.add(r);
                return r;
            });
            when(recipientRepo.findAllByUsernameAndNotificationActiveTrueOrderByNotificationSentAtDesc(any()))
                    .thenAnswer(inv -> recipients.stream()
                            .filter(r -> r.getUsername().equals(inv.getArgument(0)))
                            .filter(r -> Boolean.TRUE.equals(r.getNotification().getActive()))
                            .toList());
            when(recipientRepo.existsByNotificationIdAndUsername(any(), any())).thenAnswer(inv ->
                    recipients.stream().anyMatch(r -> r.getNotification().getId().equals(inv.getArgument(0))
                            && r.getUsername().equals(inv.getArgument(1))));

            HouseholdRepository householdRepo = mock(HouseholdRepository.class);
            when(householdRepo.findById(1)).thenReturn(Optional.of(household));
            when(householdRepo.findById(2)).thenReturn(Optional.of(endedHousehold));
            when(householdRepo.findById(3)).thenReturn(Optional.of(otherHousehold));

            FeeBatchRepository batchRepo = mock(FeeBatchRepository.class);
            when(batchRepo.findById(10)).thenReturn(Optional.of(issuedBatch));
            when(batchRepo.findById(11)).thenReturn(Optional.of(draftBatch));

            AppUserRepository userRepo = mock(AppUserRepository.class);
            when(userRepo.findByUsername("resident1")).thenReturn(Optional.of(user1));
            when(userRepo.findByUsername("resident1b")).thenReturn(Optional.of(user1b));
            when(userRepo.findByUsername("resident3")).thenReturn(Optional.of(user3));
            when(userRepo.findAllByStatus(AccountStatus.ACTIVE)).thenAnswer(inv -> accounts.stream()
                    .filter(u -> u.getStatus() == AccountStatus.ACTIVE).toList());
            when(userRepo.findAllByResidentHouseholdIdAndStatus(any(), any())).thenAnswer(inv ->
                    accounts.stream()
                            .filter(u -> u.getResident() != null
                                    && u.getResident().getHousehold() != null
                                    && u.getResident().getHousehold().getId().equals(inv.getArgument(0)))
                            .filter(u -> u.getStatus() == inv.getArgument(1))
                            .toList());

            ResidencyService residency = mock(ResidencyService.class);
            when(residency.isResiding(any())).thenReturn(true);

            AccountScope scope = new AccountScope(userRepo, residency);
            HistoryRecordService history = mock(HistoryRecordService.class);
            this.notificationsService = new NotificationService(notificationRepo, recipientRepo, householdRepo,
                    batchRepo, userRepo, scope, history);

            ComplaintRepository complaintRepo = mock(ComplaintRepository.class);
            when(complaintRepo.save(any())).thenAnswer(inv -> {
                Complaint c = inv.getArgument(0);
                if (c.getId() == null) c.setId(ids.incrementAndGet());
                if (!complaints.contains(c)) complaints.add(c);
                return c;
            });
            when(complaintRepo.findById(any())).thenAnswer(inv -> complaints.stream()
                    .filter(c -> c.getId().equals(inv.getArgument(0))).findFirst());
            when(complaintRepo.findAllByOrderBySubmittedAtDesc()).thenAnswer(inv -> complaints);
            when(complaintRepo.findAllByHouseholdIdOrderBySubmittedAtDesc(any())).thenAnswer(inv ->
                    complaints.stream()
                            .filter(c -> c.getHousehold().getId().equals(inv.getArgument(0)))
                            .toList());
            when(complaintRepo.findAllByStatusOrderBySubmittedAtDesc(any())).thenAnswer(inv ->
                    complaints.stream().filter(c -> c.getStatus() == inv.getArgument(0)).toList());
            this.complaintService = new ComplaintService(complaintRepo, scope, history);

            this.residencyMock = residency;
            login("resident1");
        }

        void login(String username) {
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(username, "n/a", List.of()));
        }
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void householdNotificationSnapshotsActiveRecipientsAtSendTime() {
        Fixture f = new Fixture();
        var sent = f.notificationsService.send(new SendNotificationRequest(
                "  Thông báo thu tiền  ", "  Nội dung tháng 12  ", NotificationAudience.HOUSEHOLD, 1, 10));
        assertEquals("Thông báo thu tiền", sent.title());
        assertEquals("Nội dung tháng 12", sent.content());
        assertEquals("101 - Nguyen Van A", sent.householdLabel());
        assertEquals("T12/2026", sent.feeBatchName());
        assertTrue(sent.active());

        // Ảnh chụp: chỉ tài khoản đang hoạt động thuộc hộ tại thời điểm gửi
        assertEquals(2, f.recipients.size());
        assertEquals(1, f.notificationsService.listForResident().size());

        // Tài khoản kích hoạt sau không thấy thông báo cũ
        f.inactive.setStatus(AccountStatus.ACTIVE);
        f.login("pending");
        assertEquals(0, f.notificationsService.listForResident().size());
        assertThrows(EntityNotFoundException.class,
                () -> f.notificationsService.getForResident(sent.id()));

        // Hộ khác không thấy thông báo gửi riêng cho hộ 1
        f.login("resident3");
        assertEquals(0, f.notificationsService.listForResident().size());
    }

    @Test
    void allAudienceReachesEveryActiveAccountAndValidatesReferences() {
        Fixture f = new Fixture();
        f.notificationsService.send(new SendNotificationRequest("Bảo dưỡng", "Thang máy bảo trì",
                NotificationAudience.ALL, null, null));
        // UC051: toàn thể chỉ tới tài khoản cư dân đang hoạt động, không tới ADMIN.
        assertEquals(3, f.recipients.size());
        org.junit.jupiter.api.Assertions.assertTrue(f.recipients.stream()
                .noneMatch(r -> r.getUsername().equals("admin")));
        f.login("resident3");
        assertEquals(1, f.notificationsService.listForResident().size());

        assertThrows(InvalidRequestException.class, () -> f.notificationsService.send(
                new SendNotificationRequest("  ", "x", NotificationAudience.ALL, null, null)));
        assertThrows(InvalidRequestException.class, () -> f.notificationsService.send(
                new SendNotificationRequest("x".repeat(201), "x", NotificationAudience.ALL, null, null)));
        assertThrows(InvalidRequestException.class, () -> f.notificationsService.send(
                new SendNotificationRequest("x", " ", NotificationAudience.ALL, null, null)));
        assertThrows(InvalidRequestException.class, () -> f.notificationsService.send(
                new SendNotificationRequest("x", "y".repeat(5001), NotificationAudience.ALL, null, null)));
        assertThrows(InvalidRequestException.class, () -> f.notificationsService.send(
                new SendNotificationRequest("x", "y", NotificationAudience.HOUSEHOLD, null, null)));
        assertThrows(InvalidRequestException.class, () -> f.notificationsService.send(
                new SendNotificationRequest("x", "y", NotificationAudience.HOUSEHOLD, 2, null)));
        assertThrows(InvalidRequestException.class, () -> f.notificationsService.send(
                new SendNotificationRequest("x", "y", NotificationAudience.ALL, null, 11)));
        assertThrows(InvalidRequestException.class, () -> f.notificationsService.send(
                new SendNotificationRequest("x", "y", null, null, null)));
    }

    @Test
    void retractedNotificationDisappearsForResidentButStaysForAdmin() {
        Fixture f = new Fixture();
        var sent = f.notificationsService.send(new SendNotificationRequest("Sai sót", "Gửi nhầm",
                NotificationAudience.ALL, null, null));
        assertEquals(1, f.notificationsService.listForResident().size());

        var retracted = f.notificationsService.retract(sent.id());
        assertFalse(retracted.active());
        assertEquals("resident1", retracted.retractedBy());
        assertTrue(retracted.retractedAt() != null);
        assertEquals(0, f.notificationsService.listForResident().size());
        assertThrows(EntityNotFoundException.class, () -> f.notificationsService.getForResident(sent.id()));

        // Ban quản trị vẫn tra cứu được thông báo đã thu hồi; thu hồi lần hai bị chặn
        assertEquals(1, f.notificationsService.listForAdmin(null, null).size());
        assertEquals(1, f.notificationsService.listForAdmin(null, false).size());
        assertThrows(InvalidRequestException.class, () -> f.notificationsService.retract(sent.id()));
    }

    @Test
    void vehicleAutoCancelNotificationIsSystemScopeHousehold() {
        Fixture f = new Fixture();
        Vehicle vehicle = Vehicle.builder().id(77).household(f.household).licensePlate("29A11111").build();
        var sent = f.notificationsService.notifyVehicleAutoCancelled(vehicle);
        assertTrue(sent.systemGenerated());
        assertEquals(NotificationAudience.HOUSEHOLD, sent.audience());
        assertEquals("vehicle-registration:77", sent.sourceEvent());
        assertEquals("system", sent.createdBy());
        assertTrue(sent.content().contains("29A11111"));

        // Chỉ hộ bị tự huỷ thấy, vẫn thu hồi được như thông báo thường
        assertEquals(1, f.notificationsService.listForResident().size());
        f.login("resident3");
        assertEquals(0, f.notificationsService.listForResident().size());
        assertFalse(f.notificationsService.retract(sent.id()).active());
    }

    @Test
    void complaintLifecycleEnforcesOrderAndLockedResponse() {
        Fixture f = new Fixture();
        var submitted = f.complaintService.submit(new CreateComplaintRequest(
                ComplaintType.SUGGESTION, "  Lắp thêm camera  ", "  Đề nghị lắp camera tầng 1  "));
        assertEquals("Lắp thêm camera", submitted.title());
        assertEquals("Đề nghị lắp camera tầng 1", submitted.content());
        assertEquals(ComplaintStatus.NOT_RECEIVED, submitted.status());
        assertEquals("resident1", submitted.submittedBy());
        assertEquals(1, f.complaintService.listForResident().size());

        // Chưa tiếp nhận thì chưa xử lý được; phản hồi bắt buộc khi xử lý
        assertThrows(InvalidRequestException.class,
                () -> f.complaintService.process(submitted.id(), new ProcessComplaintRequest("ok")));

        var received = f.complaintService.receive(submitted.id());
        assertEquals(ComplaintStatus.RECEIVED, received.status());
        assertEquals("resident1", received.receivedBy());
        assertThrows(InvalidRequestException.class, () -> f.complaintService.receive(submitted.id()));

        assertThrows(InvalidRequestException.class,
                () -> f.complaintService.process(submitted.id(), new ProcessComplaintRequest("   ")));
        var processed = f.complaintService.process(submitted.id(),
                new ProcessComplaintRequest("  Đã lắp camera ngày 20/12  "));
        assertEquals(ComplaintStatus.PROCESSED, processed.status());
        assertEquals("Đã lắp camera ngày 20/12", processed.response());
        assertTrue(processed.receivedAt() != null);
        assertEquals("resident1", processed.receivedBy());
        assertThrows(InvalidRequestException.class,
                () -> f.complaintService.process(submitted.id(), new ProcessComplaintRequest("sửa lại")));
    }

    @Test
    void complaintScopeFollowsHouseholdAtReadTime() {
        Fixture f = new Fixture();
        var mine = f.complaintService.submit(new CreateComplaintRequest(
                ComplaintType.COMPLAINT, "Tiếng ồn", "Tầng trên gây ồn"));

        // Hộ khác không xem được, danh sách rỗng; BQT xem mọi hộ
        f.login("resident3");
        assertEquals(0, f.complaintService.listForResident().size());
        assertThrows(EntityNotFoundException.class, () -> f.complaintService.getForResident(mine.id()));
        assertEquals(1, f.complaintService.listForAdmin(null, null).size());
        assertEquals(1, f.complaintService.listForAdmin(null, ComplaintType.COMPLAINT).size());
        assertEquals(0, f.complaintService.listForAdmin(null, ComplaintType.SUGGESTION).size());

        // Hồ sơ hết cư trú không gửi được
        when(f.residencyMock.isResiding(50)).thenReturn(false);
        f.login("resident1");
        assertThrows(InvalidRequestException.class, () -> f.complaintService.submit(
                new CreateComplaintRequest(ComplaintType.COMPLAINT, "x", "y")));
    }
}
