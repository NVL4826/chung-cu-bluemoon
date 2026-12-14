package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ChangePasswordRequest;
import com.bluemoon.apartment.api.request.CreateResidentAccountRequest;
import com.bluemoon.apartment.api.request.DonationCampaignRequest;
import com.bluemoon.apartment.api.request.LoginRequest;
import com.bluemoon.apartment.api.request.ProfileUpdateRequest;
import com.bluemoon.apartment.application.auth.AuthService;
import com.bluemoon.apartment.application.mail.MailGateway;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.DuplicateDataException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.error.OptimisticLockConflictException;
import com.bluemoon.apartment.common.error.UnauthenticatedException;
import com.bluemoon.apartment.common.security.SessionService;
import com.bluemoon.apartment.common.security.TokenProvider;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.DonationType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Invoice;
import com.bluemoon.apartment.domain.entity.PaymentRecord;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.ApartmentRepository;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.DonationTypeRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.InvoiceRepository;
import com.bluemoon.apartment.domain.repository.OwnershipRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.PaymentItemRepository;
import com.bluemoon.apartment.domain.repository.PaymentRecordRepository;
import com.bluemoon.apartment.domain.repository.QrTransactionRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.AccountSource;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;
import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.InvoiceStatus;
import com.bluemoon.apartment.domain.vocabulary.PaymentMethod;
import com.bluemoon.apartment.domain.vocabulary.PaymentStatus;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Đợt cuối lộ trình 54 UC PARTIAL: đóng các đuôi lẻ còn lại của 15 UC PARTIAL (UC012/016/018/019/020/023/024/025/037/039/040/042/046/059/060). */
class SrsPlanWaveFinalTest {

    // ---------- UC016: ghi vết đăng nhập thất bại (giao dịch riêng) ----------

    private AppUser aliceUser(BCryptPasswordEncoder encoder, AccountStatus status) {
        return AppUser.builder().id("u1").username("alice").password(encoder.encode("correct-horse"))
                .email("alice@example.com").name("Alice").phoneNumber("0901234567")
                .roles(Set.of(UserRole.USER)).status(status).failedLoginCount(0).build();
    }

    private AuthService authService(AppUserRepository users, BCryptPasswordEncoder encoder,
                                    HistoryRecordService history) {
        TokenProvider tokens = mock(TokenProvider.class);
        when(tokens.createToken(anyString(), any(), anyInt(), anyBoolean(), any())).thenReturn("tok");
        ResidencyService residency = mock(ResidencyService.class);
        when(residency.isResiding(anyInt())).thenReturn(true);
        return new AuthService(users, encoder, tokens, mock(MailGateway.class), residency,
                mock(SessionService.class), history);
    }

    @Test
    void uc016FailedLoginsAreAuditedInNewTransaction() {
        AppUserRepository users = mock(AppUserRepository.class);
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
        HistoryRecordService history = mock(HistoryRecordService.class);
        AuthService auth = authService(users, encoder, history);
        AppUser alice = aliceUser(encoder, AccountStatus.ACTIVE);
        when(users.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(users.findByUsername("ghost")).thenReturn(Optional.empty());
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));

        // Sai mật khẩu: ghi LOGIN_FAILED (giao dịch riêng) kèm bộ đếm, vẫn báo lỗi chung chung.
        assertThrows(UnauthenticatedException.class, () -> auth.login(new LoginRequest("alice", "wrong-pass")));
        verify(history).recordActionInNewTransaction(eq("AppUser"), eq("u1"), eq("LOGIN_FAILED"),
                contains("failedLoginCount: -> 1"));
        assertEquals(1, alice.getFailedLoginCount());

        // Tài khoản không tồn tại: ghi với entityId là tên đăng nhập đã chuẩn hoá.
        assertThrows(UnauthenticatedException.class, () -> auth.login(new LoginRequest("ghost", "whatever1")));
        verify(history).recordActionInNewTransaction(eq("AppUser"), eq("ghost"), eq("LOGIN_FAILED"),
                contains("unknown username"));

        // Mật khẩu đúng nhưng tài khoản chờ kích hoạt: ghi LOGIN_FAILED lý do trạng thái.
        AppUser pending = aliceUser(encoder, AccountStatus.PENDING_ACTIVATION);
        when(users.findByUsername("alice")).thenReturn(Optional.of(pending));
        var blocked = assertThrows(UnauthenticatedException.class,
                () -> auth.login(new LoginRequest("alice", "correct-horse")));
        assertEquals("Account is not activated yet", blocked.getMessage());
        verify(history).recordActionInNewTransaction(eq("AppUser"), eq("u1"), eq("LOGIN_FAILED"),
                contains("not activated"));
    }

    // ---------- UC023: nhập lại mật khẩu mới ----------

    @Test
    void uc023PasswordChangeRequiresMatchingConfirmationWhenSent() {
        AppUserRepository users = mock(AppUserRepository.class);
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
        HistoryRecordService history = mock(HistoryRecordService.class);
        AuthService auth = authService(users, encoder, history);
        AppUser alice = aliceUser(encoder, AccountStatus.ACTIVE);
        when(users.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));

        assertThrows(InvalidRequestException.class, () -> auth.changePassword("alice",
                new ChangePasswordRequest("correct-horse", "new-secret-password-9", "khac-nhau-12345")));
        verify(users, never()).save(any());

        auth.changePassword("alice",
                new ChangePasswordRequest("correct-horse", "new-secret-password-9", "new-secret-password-9"));
        verify(history).recordAction(eq("AppUser"), eq("u1"), eq("CHANGE_PASSWORD"), anyString());
    }

    // ---------- UC018 preview + UC019 activatedAt/verification + UC020 lockKind + UC024 activatedAt ----------

    private UserService userService(AppUserRepository users, ResidentRepository residents,
                                    ResidencyService residency, HistoryRecordService history) {
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        when(encoder.encode(any())).thenReturn("hash");
        return new UserService(users, encoder, residents, residency, history);
    }

    @Test
    void uc018ResidentPreviewReportsEligibility() {
        AppUserRepository users = mock(AppUserRepository.class);
        ResidentRepository residents = mock(ResidentRepository.class);
        ResidencyService residency = mock(ResidencyService.class);
        when(residency.isResiding(5)).thenReturn(true);
        Household household = Household.builder().id(1).householdCode("HH01").apartmentNumber("101").build();
        Resident resident = Resident.builder().id(5).household(household).fullName("Nguyen Van A")
                .dateOfBirth(LocalDate.of(1990, 1, 1)).build();
        when(residents.findById(5)).thenReturn(Optional.of(resident));
        when(users.existsByResidentIdAndStatusNot(5, AccountStatus.CANCELLED)).thenReturn(false);
        UserService service = userService(users, residents, residency, mock(HistoryRecordService.class));

        var preview = service.residentAccountPreview(5);
        assertTrue(preview.eligible());
        assertNull(preview.blockedReason());
        assertEquals("101", preview.apartmentNumber());

        when(users.existsByResidentIdAndStatusNot(5, AccountStatus.CANCELLED)).thenReturn(true);
        var blocked = service.residentAccountPreview(5);
        assertFalse(blocked.eligible());
        assertTrue(blocked.blockedReason().contains("already has"));
    }

    @Test
    void uc019Uc024ActivationStampsAndUc020LockKinds() {
        AppUserRepository users = mock(AppUserRepository.class);
        ResidentRepository residents = mock(ResidentRepository.class);
        ResidencyService residency = mock(ResidencyService.class);
        when(residency.isResiding(anyInt())).thenReturn(true);
        HistoryRecordService history = mock(HistoryRecordService.class);
        UserService service = userService(users, residents, residency, history);
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));

        Resident resident = Resident.builder().id(5).fullName("Nguyen Van A")
                .dateOfBirth(LocalDate.of(1990, 1, 1)).build();
        when(residents.findById(5)).thenReturn(Optional.of(resident));
        when(users.existsByResidentIdAndStatusNot(5, AccountStatus.CANCELLED)).thenReturn(false);
        AppUser pending = AppUser.builder().id("u9").username("bobby").name("Nguyen Van A")
                .declaredBirthYear(1990)
                .status(AccountStatus.PENDING_ACTIVATION).source(AccountSource.SELF_REGISTERED)
                .roles(Set.of(UserRole.USER)).build();
        when(users.findByUsername("bobby")).thenReturn(Optional.of(pending));
        service.activate("bobby", new com.bluemoon.apartment.api.request.ActivateAccountRequest(
                5, true, "IN_PERSON"));
        assertNotNull(pending.getActivatedAt());
        assertEquals(Boolean.TRUE, pending.getIdentityVerified());
        assertEquals("IN_PERSON", pending.getVerificationMethod());
        verify(history).recordAction(eq("AppUser"), eq("u9"), eq("ACTIVATE"),
                contains("verificationMethod: -> IN_PERSON"));

        var activated = ResponseMappers.toUserResponse(pending);
        assertEquals(pending.getActivatedAt(), activated.lastActivatedAt());
        assertNull(activated.lockKind());

        AppUser adminLocked = AppUser.builder().id("u20").username("lockeduser").name("L")
                .status(AccountStatus.LOCKED).lockReason("vi pham").roles(Set.of(UserRole.USER)).build();
        assertEquals("ADMIN_LOCKED", ResponseMappers.toUserResponse(adminLocked).lockKind());
        AppUser tempLocked = AppUser.builder().id("u21").username("tempuser").name("T")
                .status(AccountStatus.ACTIVE).lockedUntil(LocalDateTime.now().plusMinutes(10))
                .roles(Set.of(UserRole.USER)).build();
        assertEquals("TEMPORARY_LOCKOUT", ResponseMappers.toUserResponse(tempLocked).lockKind());
        AppUser invalidated = AppUser.builder().id("u22").username("invuser").name("I")
                .status(AccountStatus.ACTIVE).passwordInvalidated(true).roles(Set.of(UserRole.USER)).build();
        assertEquals("PASSWORD_INVALIDATED", ResponseMappers.toUserResponse(invalidated).lockKind());
    }

    // ---------- UC025: direct verification + recheck ----------

    @Test
    void uc025ResetRequiresDirectVerificationWhenSentAndRechecksStatus() {
        AppUserRepository users = mock(AppUserRepository.class);
        HistoryRecordService history = mock(HistoryRecordService.class);
        UserService service = userService(users, mock(ResidentRepository.class),
                mock(ResidencyService.class), history);
        AppUser active = AppUser.builder().id("u13").username("bobby").name("Bob")
                .status(AccountStatus.ACTIVE).roles(Set.of(UserRole.USER)).build();
        when(users.findByUsername("bobby")).thenReturn(Optional.of(active));
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));

        assertThrows(InvalidRequestException.class, () -> service.adminResetPassword("bobby", false));
        var reset = service.adminResetPassword("bobby", true);
        ArgumentCaptor<String> details = ArgumentCaptor.forClass(String.class);
        verify(history).recordAction(eq("AppUser"), eq("u13"), eq("RESET_PASSWORD"), details.capture());
        assertTrue(details.getValue().contains("directVerified: -> true"));
        assertFalse(details.getValue().contains(reset.temporaryPassword()));

        // Kiểm lại ngay trước lưu: bản ghi vừa tải lại đã bị huỷ -> chặn.
        AppUser justCancelled = AppUser.builder().id("u13").username("bobby").name("Bob")
                .status(AccountStatus.CANCELLED).roles(Set.of(UserRole.USER)).build();
        when(users.findByUsername("bobby")).thenReturn(Optional.of(active), Optional.of(justCancelled));
        assertThrows(InvalidRequestException.class, () -> service.adminResetPassword("bobby", true));
    }

    // ---------- UC012/UC037: recheck before save ----------

    @Test
    void uc012CreateRechecksApartmentNumberBeforeSave() {
        ApartmentRepository apartments = mock(ApartmentRepository.class);
        when(apartments.findAll()).thenReturn(List.of());
        when(apartments.existsByApartmentNumberIgnoreCase("B-201")).thenReturn(false, true);
        ApartmentService service = new ApartmentService(apartments, mock(OwnershipRepository.class),
                mock(HouseholdRepository.class), mock(HistoryRecordService.class));

        assertThrows(DuplicateDataException.class, () -> service.create(
                new com.bluemoon.apartment.api.request.ApartmentRequest("B-201", 2, "Studio", 45.0)));
        verify(apartments, never()).save(any());
    }

    @Test
    void uc037CreateRechecksDonationTypeActiveBeforeSave() {
        DonationCampaignRepository campaigns = mock(DonationCampaignRepository.class);
        DonationTypeRepository types = mock(DonationTypeRepository.class);
        DonationType active = DonationType.builder().id(5).name("Loai A").active(true).build();
        DonationType stopped = DonationType.builder().id(5).name("Loai A").active(false).build();
        when(types.findById(5)).thenReturn(Optional.of(active), Optional.of(stopped));
        DonationCampaignService service = new DonationCampaignService(campaigns,
                mock(DonationRepository.class), types, mock(HistoryRecordService.class));

        assertThrows(InvalidRequestException.class, () -> service.create(new DonationCampaignRequest(
                "Dot A", "mo ta", LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31), 1_000_000.0, 5)));
        verify(campaigns, never()).save(any());
    }

    // ---------- UC039/UC040: invoice optimistic lock ----------

    @Test
    void uc039Uc040InvoiceCreateAndCancelRejectStaleVersions() {
        InvoiceRepository invoices = mock(InvoiceRepository.class);
        com.bluemoon.apartment.domain.repository.FeeBatchRepository batches = mock(FeeBatchRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        FeeCollectionRepository collections = mock(FeeCollectionRepository.class);
        com.bluemoon.apartment.domain.entity.FeeBatch batch = com.bluemoon.apartment.domain.entity.FeeBatch
                .builder().id(1).period(java.time.YearMonth.of(2026, 12))
                .status(com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus.ISSUED).version(3).build();
        Household household = Household.builder().id(1).householdCode("HH01")
                .status(HouseholdStatus.ACTIVE).build();
        when(batches.findById(1)).thenReturn(Optional.of(batch));
        when(households.findById(1)).thenReturn(Optional.of(household));
        InvoiceService service = new InvoiceService(invoices, batches, households, collections,
                mock(PaymentRecordRepository.class), mock(PaymentItemRepository.class),
                mock(QrTransactionRepository.class), mock(AccountScope.class),
                mock(DonationRepository.class), mock(HistoryRecordService.class));

        assertThrows(OptimisticLockConflictException.class, () -> service.create(
                new com.bluemoon.apartment.api.request.CreateInvoiceRequest(1, 1, 2)));
        verify(invoices, never()).save(any());

        Invoice invoice = Invoice.builder().id(5).code("HD-5").feeBatch(batch).household(household)
                .status(InvoiceStatus.UNPAID).totalAmount(100_000.0).version(4).build();
        when(invoices.findById(5)).thenReturn(Optional.of(invoice));
        assertThrows(OptimisticLockConflictException.class, () -> service.cancel(5,
                new com.bluemoon.apartment.api.request.CancelInvoiceRequest("ly do", 3)));
        verify(invoices, never()).save(any());
    }

    // ---------- UC060: recordedAt from PaymentRecord ----------

    @Test
    void uc060DonationLinesUseRecordedAtFromPaymentRecords() {
        Household h1 = Household.builder().id(1).householdCode("HH01").apartmentNumber("101")
                .ownerName("Nguyen A").build();
        Household h2 = Household.builder().id(2).householdCode("HH02").apartmentNumber("102")
                .ownerName("Tran B").build();
        DonationCampaign campaign = DonationCampaign.builder().id(7).name("Quy")
                .status(DonationCampaignStatus.OPEN).targetAmount(1_000_000.0)
                .startDate(LocalDate.of(2026, 1, 1)).endDate(LocalDate.of(2026, 12, 31)).build();
        Donation olderDonationDate = Donation.builder().id(21).household(h1).donationCampaign(campaign)
                .amount(100_000.0).registrationStatus(DonationRegistrationStatus.PAID)
                .donationDate(LocalDate.of(2026, 12, 10)).build();
        Donation newerRecorded = Donation.builder().id(22).household(h2).donationCampaign(campaign)
                .amount(200_000.0).registrationStatus(DonationRegistrationStatus.PAID)
                .donationDate(LocalDate.of(2026, 12, 1)).build();
        DonationRepository donations = mock(DonationRepository.class);
        when(donations.findAllByDonationCampaignId(7)).thenReturn(List.of(olderDonationDate, newerRecorded));
        DonationCampaignRepository campaigns = mock(DonationCampaignRepository.class);
        when(campaigns.findById(7)).thenReturn(Optional.of(campaign));
        PaymentRecordRepository payments = mock(PaymentRecordRepository.class);
        when(payments.findAllByDonationId(21)).thenReturn(List.of(PaymentRecord.builder().id(31)
                .donation(olderDonationDate).method(PaymentMethod.CASH).amountVnd(100_000L)
                .status(PaymentStatus.EFFECTIVE).recordedAt(LocalDateTime.of(2026, 12, 2, 10, 0)).build()));
        when(payments.findAllByDonationId(22)).thenReturn(List.of(PaymentRecord.builder().id(32)
                .donation(newerRecorded).method(PaymentMethod.CASH).amountVnd(200_000L)
                .status(PaymentStatus.EFFECTIVE).recordedAt(LocalDateTime.of(2026, 12, 9, 10, 0)).build()));
        StatisticsService service = new StatisticsService(mock(FeeBatchRepository.class),
                mock(FeeCollectionRepository.class), campaigns, donations, mock(VehicleRepository.class),
                mock(HistoryRecordService.class), mock(ResidentRepository.class),
                mock(PopulationChangeRepository.class), payments);

        var stats = service.donationStats(7, true);
        assertEquals(2, stats.lines().size());
        // Sắp theo thời điểm ghi nhận thực tế giảm dần (22 trước dù donationDate cũ hơn).
        assertEquals(Integer.valueOf(22), stats.lines().get(0).donationId());
        assertEquals(LocalDateTime.of(2026, 12, 9, 10, 0), stats.lines().get(0).recordedAt());
        assertEquals(LocalDateTime.of(2026, 12, 2, 10, 0), stats.lines().get(1).recordedAt());
    }
}
