package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.ApartmentRequest;
import com.bluemoon.apartment.api.request.CancelPaymentRequest;
import com.bluemoon.apartment.api.request.ChangePasswordRequest;
import com.bluemoon.apartment.api.request.DonationCampaignRequest;
import com.bluemoon.apartment.api.request.DonationTypeRequest;
import com.bluemoon.apartment.api.request.EndOwnershipRequest;
import com.bluemoon.apartment.api.request.LoginRequest;
import com.bluemoon.apartment.api.request.OwnershipRequest;
import com.bluemoon.apartment.api.request.ParkingSlotRequest;
import com.bluemoon.apartment.api.request.ProfileUpdateRequest;
import com.bluemoon.apartment.api.request.RegisterRequest;
import com.bluemoon.apartment.api.request.ReplaceOwnershipRequest;
import com.bluemoon.apartment.application.auth.AuthService;
import com.bluemoon.apartment.application.mail.MailGateway;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.error.UnauthenticatedException;
import com.bluemoon.apartment.common.security.TokenProvider;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Ownership;
import com.bluemoon.apartment.domain.entity.ParkingSlot;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.ApartmentRepository;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.DonationTypeRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.OwnershipRepository;
import com.bluemoon.apartment.domain.repository.ParkingSlotRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.AccountSource;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;
import com.bluemoon.apartment.domain.vocabulary.OwnerType;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.text.Normalizer;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Đợt A1+A2 của lộ trình 54 UC PARTIAL: chặn đợt nháp/bảo mật đăng nhập (UC016/058/059/062)
 * và các validation/vòng đời mức 1 (UC010/012/013/018–023/025/030/031/037/041/049/051).
 */
class SrsPlanWaveATest {
    private static final String SECRET =
            "test-only-signing-key-that-is-deliberately-long-enough-for-hs512-0123456789";
    private static final String GOOD_PASSWORD = "correct-horse-12345";

    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    private AppUser user(AccountStatus status) {
        return AppUser.builder().id("u1").username("alice").password(encoder.encode(GOOD_PASSWORD))
                .email("alice@example.com").name("Alice").phoneNumber("0901234567")
                .roles(Set.of(UserRole.USER)).status(status).source(AccountSource.ADMIN_CREATED).build();
    }

    private AuthService authService(AppUserRepository users) {
        ResidencyService residency = mock(ResidencyService.class);
        when(residency.isResiding(anyInt())).thenReturn(true);
        return new AuthService(users, encoder, new TokenProvider(SECRET, 3_600_000),
                mock(MailGateway.class), residency);
    }

    private AppUserRepository usersWith(AppUser user) {
        AppUserRepository users = mock(AppUserRepository.class);
        when(users.findByUsername(any())).thenAnswer(inv -> Optional.of(user));
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));
        return users;
    }

    // ---------- UC016: không lộ trạng thái tài khoản khi mật khẩu sai ----------

    @Test
    void loginChecksPasswordBeforeRevealingStatus() {
        AppUser pending = user(AccountStatus.PENDING_ACTIVATION);
        AuthService auth = authService(usersWith(pending));

        var wrong = assertThrows(UnauthenticatedException.class,
                () -> auth.login(new LoginRequest("alice", "wrong-password-xx")));
        assertEquals("Invalid username or password", wrong.getMessage());

        var tooLong = assertThrows(UnauthenticatedException.class,
                () -> auth.login(new LoginRequest("alice", "x".repeat(129))));
        assertEquals("Invalid username or password", tooLong.getMessage());

        var correct = assertThrows(UnauthenticatedException.class,
                () -> auth.login(new LoginRequest("alice", GOOD_PASSWORD)));
        assertEquals("Account is not activated yet", correct.getMessage());
    }

    // ---------- UC021: tự đăng ký bắt buộc SĐT/năm sinh/số căn ----------

    @Test
    void registerRequiresPhoneBirthYearAndApartment() {
        AuthService auth = authService(mock(AppUserRepository.class));
        assertThrows(InvalidRequestException.class, () -> auth.register(new RegisterRequest(
                "newuser", GOOD_PASSWORD, "n@x.com", "New User", Set.of(UserRole.USER),
                null, 1990, "101")));
        assertThrows(InvalidRequestException.class, () -> auth.register(new RegisterRequest(
                "newuser", GOOD_PASSWORD, "n@x.com", "New User", Set.of(UserRole.USER),
                "0901234567", null, "101")));
        assertThrows(InvalidRequestException.class, () -> auth.register(new RegisterRequest(
                "newuser", GOOD_PASSWORD, "n@x.com", "New User", Set.of(UserRole.USER),
                "0901234567", 1990, " ")));
    }

    // ---------- UC022/UC023: hồ sơ cá nhân + NFC mật khẩu hiện tại ----------

    @Test
    void profileRequiresChangeAndPasswordForEmailClear() {
        AppUser active = user(AccountStatus.ACTIVE);
        AuthService auth = authService(usersWith(active));

        assertEquals("No changes to save", assertThrows(InvalidRequestException.class,
                () -> auth.updateOwnProfile("alice",
                        new ProfileUpdateRequest("0901234567", "alice@example.com", null))).getMessage());

        // Xoá email bằng chuỗi rỗng: vẫn phải đúng mật khẩu hiện tại.
        assertThrows(InvalidRequestException.class,
                () -> auth.updateOwnProfile("alice", new ProfileUpdateRequest(null, "", null)));

        auth.updateOwnProfile("alice", new ProfileUpdateRequest(null, "", GOOD_PASSWORD));
        assertNull(active.getEmail());
    }

    @Test
    void changePasswordAcceptsNfdFormOfCurrentPassword() {
        String nfcPassword = "Mật-khẩu-mạnh-12345";
        AppUser active = user(AccountStatus.ACTIVE);
        active.setPassword(encoder.encode(Normalizer.normalize(nfcPassword, Normalizer.Form.NFC)));
        AuthService auth = authService(usersWith(active));

        String nfd = Normalizer.normalize(nfcPassword, Normalizer.Form.NFD);
        var response = auth.changePassword("alice",
                new ChangePasswordRequest(nfd, "Brand-new-strong-98765"));
        assertTrue(response.token() != null);
    }

    // ---------- UC019/UC020/UC025: vòng đời tài khoản ----------

    private UserService userService(AppUserRepository users, ResidentRepository residents) {
        ResidencyService residency = mock(ResidencyService.class);
        when(residency.isResiding(anyInt())).thenReturn(true);
        return new UserService(users, encoder, residents, residency);
    }

    private Resident residentRecord() {
        Household household = Household.builder().id(1).householdCode("HH01").apartmentNumber("101").build();
        return Resident.builder().id(5).household(household).fullName("An Nguyen")
                .dateOfBirth(LocalDate.of(1990, 1, 1)).build();
    }

    @Test
    void activateChecksDeclaredFullNameAndRejectReleasesUsername() {
        AppUser pending = user(AccountStatus.PENDING_ACTIVATION);
        pending.setSource(AccountSource.SELF_REGISTERED);
        pending.setName("Wrong Person");
        pending.setDeclaredBirthYear(1990);
        pending.setDeclaredApartmentNumber("101");
        AppUserRepository users = usersWith(pending);
        when(users.existsByResidentIdAndStatusNot(5, AccountStatus.CANCELLED)).thenReturn(false);
        ResidentRepository residents = mock(ResidentRepository.class);
        when(residents.findById(5)).thenReturn(Optional.of(residentRecord()));
        UserService service = userService(users, residents);

        assertEquals("Declared full name does not match the resident record",
                assertThrows(InvalidRequestException.class,
                        () -> service.activate("alice",
                                new com.bluemoon.apartment.api.request.ActivateAccountRequest(5))).getMessage());

        service.reject("alice", "wrong person");
        assertEquals(AccountStatus.CANCELLED, pending.getStatus());
        assertTrue(pending.getUsername().startsWith("alice~"),
                "tên đăng nhập chờ bị từ chối phải được giải phóng: " + pending.getUsername());
    }

    @Test
    void cancelBlocksPendingDetachesResidentAndUnlockKeepsCounters() {
        Resident resident = residentRecord();
        AppUser active = user(AccountStatus.ACTIVE);
        active.setResident(resident);
        AppUserRepository users = usersWith(active);
        UserService service = userService(users, mock(ResidentRepository.class));

        AppUser pending = user(AccountStatus.PENDING_ACTIVATION);
        when(users.findByUsername("alice")).thenReturn(Optional.of(pending));
        assertThrows(InvalidRequestException.class, () -> service.cancel("alice", "nope"));

        when(users.findByUsername("alice")).thenReturn(Optional.of(active));
        service.cancel("alice", "left");
        assertNull(active.getResident());

        AppUser locked = user(AccountStatus.LOCKED);
        locked.setFailedLoginCount(4);
        when(users.findByUsername("alice")).thenReturn(Optional.of(locked));
        service.unlock("alice");
        assertEquals(4, locked.getFailedLoginCount());
    }

    @Test
    void adminResetBlockedForSelfRegisteredPending() {
        AppUser pending = user(AccountStatus.PENDING_ACTIVATION);
        pending.setSource(AccountSource.SELF_REGISTERED);
        AppUserRepository users = usersWith(pending);
        UserService service = userService(users, mock(ResidentRepository.class));

        assertThrows(InvalidRequestException.class, () -> service.adminResetPassword("alice"));

        pending.setSource(AccountSource.ADMIN_CREATED);
        assertTrue(service.adminResetPassword("alice").temporaryPassword() != null);
    }

    // ---------- UC030/UC037: giới hạn trường loại/đợt đóng góp ----------

    @Test
    void donationTypeLimitsAndCampaignRequiresType() {
        DonationTypeService types = new DonationTypeService(mock(DonationTypeRepository.class));
        assertThrows(InvalidRequestException.class,
                () -> types.create(new DonationTypeRequest("x".repeat(101), "d")));
        assertThrows(InvalidRequestException.class,
                () -> types.create(new DonationTypeRequest("Ok", "d".repeat(501))));

        DonationCampaignService campaigns = new DonationCampaignService(
                mock(DonationCampaignRepository.class), mock(DonationRepository.class),
                mock(DonationTypeRepository.class), mock(HistoryRecordService.class));
        assertThrows(InvalidRequestException.class, () -> campaigns.create(
                new DonationCampaignRequest("Quy", null, LocalDate.now(), null, 1000.0, null)));
        assertThrows(InvalidRequestException.class, () -> campaigns.create(
                new DonationCampaignRequest("Quy", null, LocalDate.now(), null, 0.0, 1)));
    }

    // ---------- UC010/012/013: căn hộ và chủ sở hữu ----------

    @Test
    void apartmentFloorAndOwnershipRules() {
        ApartmentRepository apartments = mock(ApartmentRepository.class);
        OwnershipRepository ownerships = mock(OwnershipRepository.class);
        ApartmentService service = new ApartmentService(apartments, ownerships,
                mock(HouseholdRepository.class));

        assertThrows(InvalidRequestException.class,
                () -> service.create(new ApartmentRequest("101", 0, "2PN", 50.0)));

        Apartment apartment = Apartment.builder().id(7).code("CH-7").apartmentNumber("101").build();
        Ownership owner = Ownership.builder().id(3).apartment(apartment)
                .ownerType(OwnerType.INDIVIDUAL).name("An Nguyen")
                .startDate(LocalDate.of(2026, 1, 1)).build();
        when(ownerships.findById(3)).thenReturn(Optional.of(owner));
        when(apartments.findById(7)).thenReturn(Optional.of(apartment));
        when(ownerships.findAllByApartmentIdAndEndDateIsNull(7)).thenReturn(List.of(owner));
        when(ownerships.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(ownerships.countByApartmentIdAndEndDateIsNull(7)).thenReturn(1L);

        assertEquals("Owner type cannot be changed", assertThrows(InvalidRequestException.class,
                () -> service.updateOwnership(7, 3, new OwnershipRequest(OwnerType.ORGANIZATION,
                        "An Nguyen", "0901234567", null, LocalDate.of(2026, 1, 1)))).getMessage());

        // Thay thế với ngày hiệu lực bằng ngày bắt đầu của chủ cũ: được phép.
        var replaced = service.replaceOwnership(7, 3, new ReplaceOwnershipRequest(
                OwnerType.INDIVIDUAL, "Binh Tran", "0901234567", null,
                LocalDate.of(2026, 1, 1), "sold"));
        assertEquals(LocalDate.of(2026, 1, 1), replaced.startDate());

        // Kết thúc trước ngày bắt đầu muộn nhất của chủ còn lại: bị chặn.
        Ownership second = Ownership.builder().id(4).apartment(apartment)
                .ownerType(OwnerType.INDIVIDUAL).name("Cuong Le")
                .startDate(LocalDate.of(2026, 6, 1)).build();
        Ownership first = Ownership.builder().id(5).apartment(apartment)
                .ownerType(OwnerType.INDIVIDUAL).name("Dung Pham")
                .startDate(LocalDate.of(2025, 1, 1)).build();
        when(ownerships.findById(5)).thenReturn(Optional.of(first));
        when(ownerships.findAllByApartmentIdAndEndDateIsNull(7)).thenReturn(List.of(first, second));
        when(ownerships.countByApartmentIdAndEndDateIsNull(7)).thenReturn(2L);
        assertThrows(InvalidRequestException.class, () -> service.endOwnership(7, 5,
                new EndOwnershipRequest(LocalDate.of(2026, 1, 1), "sold")));
    }

    // ---------- UC041/UC049: huỷ ghi nhận và vị trí đã ngừng ----------

    @Test
    void cancelPaymentReasonLimitAndStoppedSlotDescription() {
        PaymentService payments = new PaymentService(null, null, null, null);
        assertThrows(InvalidRequestException.class, () -> payments.cancelPayment(1,
                new CancelPaymentRequest("x".repeat(501), null, null)));

        ParkingSlotRepository slots = mock(ParkingSlotRepository.class);
        ParkingSlot slot = ParkingSlot.builder().id(1).code("A1").area("Khu A")
                .description("old").stopped(true).everAssigned(false).build();
        when(slots.findById(1)).thenReturn(Optional.of(slot));
        when(slots.save(any())).thenAnswer(inv -> inv.getArgument(0));
        ParkingSlotService service = new ParkingSlotService(slots, mock(VehicleRepository.class));

        var updated = service.update(1, new ParkingSlotRequest("A1", "Khu A", "new desc"));
        assertEquals("new desc", updated.description());
        assertThrows(InvalidRequestException.class,
                () -> service.update(1, new ParkingSlotRequest("B2", "Khu A", "x")));
    }

    // ---------- UC059/UC062: thống kê theo isPaid + ngày chốt bắt buộc ----------

    @Test
    void householdCountsUsesIsPaidAndOverdueRequiresCutoff() {
        FeeBatch batch = FeeBatch.builder().id(1).name("Issued")
                .status(FeeBatchStatus.ISSUED).dueDate(LocalDate.of(2026, 1, 1)).build();
        FeeBatchRepository batchRepo = mock(FeeBatchRepository.class);
        when(batchRepo.findById(1)).thenReturn(Optional.of(batch));
        FeeCollectionRepository collRepo = mock(FeeCollectionRepository.class);
        Household h1 = Household.builder().id(1).householdCode("HH1").apartmentNumber("101").build();
        Household h2 = Household.builder().id(2).householdCode("HH2").apartmentNumber("102").build();
        FeeType type = FeeType.builder().id(1).name("Phi quan ly").build();
        FeeCollection zeroUnpaid = FeeCollection.builder().id(1).household(h1).feeType(type)
                .feeBatch(batch).amount(0.0).isPaid(false).voided(false).build();
        FeeCollection paid = FeeCollection.builder().id(2).household(h2).feeType(type)
                .feeBatch(batch).amount(100000.0).isPaid(true).voided(false).build();
        when(collRepo.findAllByFeeBatchId(1)).thenReturn(List.of(zeroUnpaid, paid));

        StatisticsService service = new StatisticsService(batchRepo, collRepo,
                mock(DonationCampaignRepository.class), mock(DonationRepository.class),
                mock(VehicleRepository.class), mock(HistoryRecordService.class));

        var counts = service.householdCounts(1, LocalDate.of(2026, 2, 1));
        assertEquals(2, counts.totalHouseholds());
        assertEquals(1, counts.paidAll()); // hộ khoản 0 đồng chưa nộp không tính "đã nộp hết"
        assertEquals(1, counts.unpaidAll());

        assertEquals("Cutoff date is required for the overdue scope",
                assertThrows(InvalidRequestException.class,
                        () -> service.overdueList(1, null, true, null, null)).getMessage());
    }
}
