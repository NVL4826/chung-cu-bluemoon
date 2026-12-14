package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.CancelInvoiceRequest;
import com.bluemoon.apartment.api.request.CancelPaymentRequest;
import com.bluemoon.apartment.api.request.ChangePasswordRequest;
import com.bluemoon.apartment.api.request.CreateFeeBatchRequest;
import com.bluemoon.apartment.api.request.CreateInvoiceRequest;
import com.bluemoon.apartment.api.request.CreateResidentAccountRequest;
import com.bluemoon.apartment.api.request.DonationTypeRequest;
import com.bluemoon.apartment.api.request.EndOwnershipRequest;
import com.bluemoon.apartment.api.request.FeeBatchTypeRequest;
import com.bluemoon.apartment.api.request.LoginRequest;
import com.bluemoon.apartment.api.request.OwnershipRequest;
import com.bluemoon.apartment.api.request.ParkingSlotRequest;
import com.bluemoon.apartment.api.request.ProfileUpdateRequest;
import com.bluemoon.apartment.api.request.QrConfirmRequest;
import com.bluemoon.apartment.api.request.RegisterRequest;
import com.bluemoon.apartment.api.request.ReplaceOwnershipRequest;
import com.bluemoon.apartment.application.auth.AuthService;
import com.bluemoon.apartment.application.mail.MailGateway;
import com.bluemoon.apartment.common.security.SessionService;
import com.bluemoon.apartment.common.security.TokenProvider;
import com.bluemoon.apartment.common.validation.ContactValidator;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.DonationType;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeBatchType;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Invoice;
import com.bluemoon.apartment.domain.entity.Ownership;
import com.bluemoon.apartment.domain.entity.PaymentItem;
import com.bluemoon.apartment.domain.entity.PaymentRecord;
import com.bluemoon.apartment.domain.entity.ParkingSlot;
import com.bluemoon.apartment.domain.entity.QrTransaction;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.repository.ApartmentRepository;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.DonationTypeRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchHouseholdAmountRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchTypeRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.FeeTypeRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.InvoiceRepository;
import com.bluemoon.apartment.domain.repository.OwnershipRepository;
import com.bluemoon.apartment.domain.repository.ParkingSlotRepository;
import com.bluemoon.apartment.domain.repository.PaymentItemRepository;
import com.bluemoon.apartment.domain.repository.PaymentRecordRepository;
import com.bluemoon.apartment.domain.repository.QrTransactionRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.InvoiceStatus;
import com.bluemoon.apartment.domain.vocabulary.OwnerType;
import com.bluemoon.apartment.domain.vocabulary.PaymentMethod;
import com.bluemoon.apartment.domain.vocabulary.QrTransactionStatus;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Đợt C1 lộ trình 54 UC PARTIAL: ghi vết nghiệp vụ còn thiếu theo mục 5.1 (có test cho từng service). */
class SrsPlanWaveC1Test {

    // ---------- NV02: AuthService (UC016/017/021/022/023) ----------

    private AppUser alice(BCryptPasswordEncoder encoder) {
        return AppUser.builder().id("u1").username("alice").password(encoder.encode("correct-horse"))
                .email("alice@example.com").name("Alice").phoneNumber("0901234567")
                .roles(Set.of(UserRole.USER)).status(AccountStatus.ACTIVE).build();
    }

    private AuthService authService(AppUserRepository users, BCryptPasswordEncoder encoder,
                                    SessionService sessions, HistoryRecordService history) {
        TokenProvider tokens = mock(TokenProvider.class);
        when(tokens.createToken(anyString(), any(), anyInt(), anyBoolean(), any()))
                .thenReturn("tok");
        ResidencyService residency = mock(ResidencyService.class);
        when(residency.isResiding(anyInt())).thenReturn(true);
        return new AuthService(users, encoder, tokens, mock(MailGateway.class), residency, sessions, history);
    }

    @Test
    void uc021Uc016Uc023Uc022Uc017AuthActionsRecordHistory() {
        AppUserRepository users = mock(AppUserRepository.class);
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
        SessionService sessions = mock(SessionService.class);
        when(sessions.open(anyString(), any())).thenReturn("sid-1");
        HistoryRecordService history = mock(HistoryRecordService.class);
        AuthService auth = authService(users, encoder, sessions, history);
        AppUser alice = alice(encoder);
        when(users.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));

        auth.login(new LoginRequest("alice", "correct-horse"));
        verify(history).recordAction(eq("AppUser"), eq("u1"), eq("LOGIN"), contains("lastLoginAt"));

        auth.changePassword("alice", new ChangePasswordRequest("correct-horse", "new-secret-password-9"));
        verify(history).recordAction(eq("AppUser"), eq("u1"), eq("CHANGE_PASSWORD"), contains("tokenVersion"));

        alice.setPassword(encoder.encode("correct-horse"));
        auth.updateOwnProfile("alice", new ProfileUpdateRequest("0912345678", null, null));
        verify(history).recordAction(eq("AppUser"), eq("u1"), eq("UPDATE_PROFILE"),
                contains("0901234567 -> 0912345678"));

        auth.logout("alice", "sid-1");
        verify(history).recordAction(eq("AppUser"), eq("u1"), eq("LOGOUT"), contains("sid-1"));
        verify(sessions).revoke("alice", "sid-1");

        when(users.findByUsername("alice2")).thenReturn(Optional.empty());
        auth.register(new RegisterRequest("alice2", "correct-horse-12345", "a2@example.com", "Alice Two",
                null, "0901234567", 1990, "101"));
        verify(history).recordAction(eq("AppUser"), anyString(), eq("REGISTER"), contains("alice2"));
    }

    // ---------- NV02: UserService (UC018/019/020/025) ----------

    private AppUser bob(String id, AccountStatus status) {
        return AppUser.builder().id(id).username("bobby").password("hash").name("Bob")
                .roles(Set.of(UserRole.USER)).status(status).build();
    }

    private UserService userService(AppUserRepository users, ResidentRepository residents,
                                    ResidencyService residency, HistoryRecordService history) {
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        when(encoder.encode(any())).thenReturn("hash");
        return new UserService(users, encoder, residents, residency, history);
    }

    @Test
    void uc018Uc019Uc020Uc025UserLifecycleRecordsHistoryWithoutSecrets() {
        AppUserRepository users = mock(AppUserRepository.class);
        ResidentRepository residents = mock(ResidentRepository.class);
        ResidencyService residency = mock(ResidencyService.class);
        when(residency.isResiding(anyInt())).thenReturn(true);
        HistoryRecordService history = mock(HistoryRecordService.class);
        UserService service = userService(users, residents, residency, history);
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));

        Resident resident = Resident.builder().id(5).fullName("Nguyen Van A")
                .dateOfBirth(LocalDate.of(1990, 1, 1)).email("a@example.com")
                .phoneNumber(ContactValidator.normalizeIndividualPhone("0901234567")).build();
        when(residents.findById(5)).thenReturn(Optional.of(resident));
        when(users.existsByResidentIdAndStatusNot(5, AccountStatus.CANCELLED)).thenReturn(false);
        when(users.existsByUsername("bobby")).thenReturn(false);
        service.createResidentAccount(new CreateResidentAccountRequest(5, "bobby"));
        verify(history).recordAction(eq("AppUser"), anyString(), eq("CREATE_RESIDENT_ACCOUNT"),
                contains("residentId: -> 5"));

        AppUser pending = bob("u9", AccountStatus.PENDING_ACTIVATION);
        when(users.findByUsername("bobby")).thenReturn(Optional.of(pending));
        service.activate("bobby", new com.bluemoon.apartment.api.request.ActivateAccountRequest(5));
        verify(history).recordAction(eq("AppUser"), eq("u9"), eq("ACTIVATE"),
                contains("PENDING_ACTIVATION -> ACTIVE"));

        AppUser pending2 = bob("u10", AccountStatus.PENDING_ACTIVATION);
        when(users.findByUsername("bobby")).thenReturn(Optional.of(pending2));
        service.reject("bobby", "thong tin khong khop");
        verify(history).recordAction(eq("AppUser"), eq("u10"), eq("REJECT_ACTIVATION"),
                contains("usernameReleased: -> true"));

        AppUser active = bob("u11", AccountStatus.ACTIVE);
        when(users.findByUsername("bobby")).thenReturn(Optional.of(active));
        service.lock("bobby", "vi pham quy dinh");
        verify(history).recordAction(eq("AppUser"), eq("u11"), eq("LOCK"), contains("vi pham quy dinh"));

        AppUser locked = bob("u12", AccountStatus.LOCKED);
        when(users.findByUsername("bobby")).thenReturn(Optional.of(locked));
        service.unlock("bobby");
        verify(history).recordAction(eq("AppUser"), eq("u12"), eq("UNLOCK"), contains("LOCKED -> ACTIVE"));

        AppUser active2 = bob("u13", AccountStatus.ACTIVE);
        when(users.findByUsername("bobby")).thenReturn(Optional.of(active2));
        var reset = service.adminResetPassword("bobby");
        ArgumentCaptor<String> details = ArgumentCaptor.forClass(String.class);
        verify(history).recordAction(eq("AppUser"), eq("u13"), eq("RESET_PASSWORD"), details.capture());
        assertFalse(details.getValue().contains(reset.temporaryPassword()));

        AppUser active3 = bob("u14", AccountStatus.ACTIVE);
        when(users.findByUsername("bobby")).thenReturn(Optional.of(active3));
        service.cancel("bobby", "nguoi dung yeu cau");
        verify(history).recordAction(eq("AppUser"), eq("u14"), eq("CANCEL"),
                contains("nguoi dung yeu cau"));
    }

    // ---------- NV01: ApartmentService (UC013) ----------

    private ApartmentService apartmentService(ApartmentRepository apartments, OwnershipRepository ownerships,
                                              HouseholdRepository households, HistoryRecordService history) {
        return new ApartmentService(apartments, ownerships, households, history);
    }

    @Test
    void uc013ApartmentAndOwnershipChangesRecordHistory() {
        ApartmentRepository apartments = mock(ApartmentRepository.class);
        OwnershipRepository ownerships = mock(OwnershipRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        HistoryRecordService history = mock(HistoryRecordService.class);
        AtomicInteger ids = new AtomicInteger(100);
        when(households.findAllByApartmentId(any())).thenReturn(List.of());
        when(ownerships.findAllByApartmentIdOrderByStartDateDesc(any())).thenReturn(List.of());
        when(ownerships.findAllByApartmentIdAndEndDateIsNull(any())).thenReturn(List.of());
        when(apartments.save(any())).thenAnswer(inv -> {
            Apartment a = inv.getArgument(0);
            if (a.getId() == null) a.setId(ids.incrementAndGet());
            return a;
        });
        when(ownerships.save(any())).thenAnswer(inv -> {
            Ownership o = inv.getArgument(0);
            if (o.getId() == null) o.setId(ids.incrementAndGet());
            return o;
        });
        ApartmentService service = apartmentService(apartments, ownerships, households, history);

        Apartment apartment = Apartment.builder().id(7).code("CH-1").apartmentNumber("A-101")
                .floor(1).type("Studio").areaM2(45.0).build();
        when(apartments.findById(7)).thenReturn(Optional.of(apartment));
        service.update(7, new com.bluemoon.apartment.api.request.ApartmentRequest("A-102", 2, "Loft", 50.0));
        verify(history).recordAction(eq("Apartment"), eq(7), eq("UPDATE"), contains("A-101 -> A-102"));

        service.addOwnership(7, new OwnershipRequest(OwnerType.INDIVIDUAL, "Nguyen Van A", null, null,
                LocalDate.of(2026, 1, 1)));
        verify(history).recordAction(eq("Ownership"), anyInt(), eq("CREATE"), contains("Nguyen Van A"));

        Ownership ownership = Ownership.builder().id(31).apartment(apartment)
                .ownerType(OwnerType.INDIVIDUAL).name("Old Name").phoneNumber("0901111111")
                .startDate(LocalDate.of(2026, 1, 1)).build();
        when(ownerships.findById(31)).thenReturn(Optional.of(ownership));
        when(ownerships.findAllByApartmentIdAndEndDateIsNull(7)).thenReturn(List.of(ownership));
        service.updateOwnership(7, 31, new OwnershipRequest(OwnerType.INDIVIDUAL, "New Name",
                "0902222222", null, LocalDate.of(2026, 1, 1)));
        verify(history).recordAction(eq("Ownership"), eq(31), eq("UPDATE"),
                contains("Old Name -> New Name"));

        Ownership other = Ownership.builder().id(32).apartment(apartment)
                .ownerType(OwnerType.INDIVIDUAL).name("Other").startDate(LocalDate.of(2026, 1, 1)).build();
        when(ownerships.countByApartmentIdAndEndDateIsNull(7)).thenReturn(2L);
        when(ownerships.findAllByApartmentIdAndEndDateIsNull(7)).thenReturn(List.of(ownership, other));
        service.endOwnership(7, 31, new EndOwnershipRequest(LocalDate.of(2026, 6, 1), "sold"));
        verify(history).recordAction(eq("Ownership"), eq(31), eq("END"), contains("sold"));

        Ownership current = Ownership.builder().id(33).apartment(apartment)
                .ownerType(OwnerType.INDIVIDUAL).name("Current").startDate(LocalDate.of(2026, 1, 1)).build();
        when(ownerships.findById(33)).thenReturn(Optional.of(current));
        when(ownerships.findAllByApartmentIdAndEndDateIsNull(7)).thenReturn(List.of(current));
        service.replaceOwnership(7, 33, new ReplaceOwnershipRequest(OwnerType.ORGANIZATION, "Cong ty B",
                null, null, LocalDate.of(2026, 6, 1), "sold"));
        verify(history).recordAction(eq("Ownership"), anyInt(), eq("REPLACE"),
                contains("replacesOwnershipId: -> 33"));
    }

    // ---------- NV03: DonationTypeService (UC030/031) + FeeTypeService (UC028) ----------

    @Test
    void uc030Uc031DonationTypeAndUc028FeeTypeStopRecordHistory() {
        DonationTypeRepository types = mock(DonationTypeRepository.class);
        HistoryRecordService history = mock(HistoryRecordService.class);
        when(types.findByNameIgnoreCase(any())).thenReturn(Optional.empty());
        when(types.save(any())).thenAnswer(inv -> {
            DonationType t = inv.getArgument(0);
            if (t.getId() == null) t.setId(3);
            return t;
        });
        DonationTypeService donationTypes = new DonationTypeService(types,
                mock(DonationCampaignRepository.class), history);
        donationTypes.create(new DonationTypeRequest("Quy ho tro", "mo ta"));
        verify(history).recordAction(eq("DonationType"), eq(3), eq("CREATE"), contains("Quy ho tro"));

        DonationType existing = DonationType.builder().id(3).name("Quy ho tro").description("old")
                .active(true).build();
        when(types.findById(3)).thenReturn(Optional.of(existing));
        donationTypes.update(3, new DonationTypeRequest("Quy moi", "new"));
        verify(history).recordAction(eq("DonationType"), eq(3), eq("UPDATE"),
                contains("Quy ho tro -> Quy moi"));

        donationTypes.stopApplying(3);
        verify(history).recordAction(eq("DonationType"), eq(3), eq("STOP_APPLYING"),
                contains("active: true -> false"));

        FeeTypeRepository feeTypes = mock(FeeTypeRepository.class);
        FeeType feeType = FeeType.builder().id(10).name("Phi dien tich").active(true)
                .calculationType(FeeCalculationType.PER_AREA).build();
        when(feeTypes.findById(10)).thenReturn(Optional.of(feeType));
        when(feeTypes.save(any())).thenAnswer(inv -> inv.getArgument(0));
        FeeTypeService feeTypeService = new FeeTypeService(feeTypes,
                mock(FeeCollectionRepository.class), history, mock(FeeBatchTypeRepository.class));
        feeTypeService.stopApplying(10);
        verify(history).recordAction(eq("FeeType"), eq(10), eq("STOP_APPLYING"),
                contains("active: true -> false"));
    }

    // ---------- NV03: FeeBatchService (UC033/034) ----------

    private static class FeeBatchFixture {
        final List<FeeBatch> batches = new ArrayList<>();
        final List<FeeBatchType> batchTypes = new ArrayList<>();
        final AtomicInteger batchIds = new AtomicInteger(0);
        final AtomicInteger typeIds = new AtomicInteger(0);
        final HistoryRecordService history = mock(HistoryRecordService.class);
        final FeeType areaFee = FeeType.builder().id(10).name("Phi dien tich").active(true)
                .calculationType(FeeCalculationType.PER_AREA).build();
        final FeeBatchService service;

        FeeBatchFixture() {
            FeeBatchRepository batchRepo = mock(FeeBatchRepository.class);
            when(batchRepo.save(any())).thenAnswer(inv -> {
                FeeBatch b = inv.getArgument(0);
                if (b.getId() == null) b.setId(batchIds.incrementAndGet());
                if (!batches.contains(b)) batches.add(b);
                return b;
            });
            when(batchRepo.findById(any())).thenAnswer(inv -> batches.stream()
                    .filter(b -> b.getId().equals(inv.getArgument(0))).findFirst());
            FeeBatchTypeRepository typeRepo = mock(FeeBatchTypeRepository.class);
            when(typeRepo.save(any())).thenAnswer(inv -> {
                FeeBatchType t = inv.getArgument(0);
                if (t.getId() == null) t.setId(typeIds.incrementAndGet());
                if (!batchTypes.contains(t)) batchTypes.add(t);
                return t;
            });
            when(typeRepo.findAllByFeeBatchId(any())).thenAnswer(inv -> batchTypes.stream()
                    .filter(t -> t.getFeeBatch().getId().equals(inv.getArgument(0))).toList());
            doAnswer(inv -> {
                batchTypes.removeIf(t -> t.getFeeBatch().getId().equals(inv.getArgument(0)));
                return null;
            }).when(typeRepo).deleteAllByFeeBatchId(any());
            FeeTypeRepository feeTypeRepo = mock(FeeTypeRepository.class);
            when(feeTypeRepo.findById(10)).thenReturn(Optional.of(areaFee));
            FeeCollectionRepository collectionRepo = mock(FeeCollectionRepository.class);
            when(collectionRepo.findAllByFeeBatchId(any())).thenReturn(List.of());
            HouseholdRepository householdRepo = mock(HouseholdRepository.class);
            when(householdRepo.findAll()).thenReturn(List.of());
            this.service = new FeeBatchService(batchRepo, typeRepo,
                    mock(FeeBatchHouseholdAmountRepository.class), feeTypeRepo, collectionRepo,
                    householdRepo, mock(ResidentRepository.class), mock(VehicleRepository.class), history);
        }

        CreateFeeBatchRequest request(String name) {
            return new CreateFeeBatchRequest(name, null, YearMonth.of(2026, 12),
                    LocalDate.now().plusDays(30),
                    List.of(new FeeBatchTypeRequest(10, 5_000L, null, null, null)));
        }
    }

    @Test
    void uc033Uc034FeeBatchLifecycleRecordsHistory() {
        FeeBatchFixture f = new FeeBatchFixture();
        var draft = f.service.createDraft(f.request("Dot 12"));
        verify(f.history).recordAction(eq("FeeBatch"), eq(draft.id()), eq("CREATE"),
                contains("feeTypes: -> 1"));

        f.service.updateDraft(draft.id(), f.request("Dot 12 (sua)"));
        verify(f.history).recordAction(eq("FeeBatch"), eq(draft.id()), eq("UPDATE_DRAFT"),
                contains("Dot 12 -> Dot 12 (sua)"));

        f.service.issue(draft.id());
        verify(f.history).recordAction(eq("FeeBatch"), eq(draft.id()), eq("ISSUE"),
                contains("items: -> 0"));

        f.service.close(draft.id());
        verify(f.history).recordAction(eq("FeeBatch"), eq(draft.id()), eq("CLOSE"),
                contains("ISSUED -> CLOSED"));

        var replacement = f.service.replace(draft.id());
        verify(f.history).recordAction(eq("FeeBatch"), eq(replacement.id()), eq("CREATE_REPLACEMENT"),
                contains("replacesBatchId: -> " + draft.id()));
        // C3: đợt gốc chỉ đóng (REPLACED) cùng lúc phát hành đợt thay thế.
        f.service.issue(replacement.id());
        verify(f.history).recordAction(eq("FeeBatch"), eq(draft.id()), eq("REPLACED"),
                contains("replacedByBatchId: -> " + replacement.id()));

        var draft2 = f.service.createDraft(f.request("Dot 1"));
        f.service.cancelDraft(draft2.id());
        verify(f.history).recordAction(eq("FeeBatch"), eq(draft2.id()), eq("CANCEL_DRAFT"),
                contains("DRAFT -> DRAFT_CANCELLED"));
    }

    // ---------- NV04: InvoiceService (UC039) ----------

    @Test
    void uc039InvoiceCreateAndCancelRecordHistory() {
        Household household = Household.builder().id(1).householdCode("HH01").apartmentNumber("101")
                .status(HouseholdStatus.ACTIVE).build();
        FeeType area = FeeType.builder().id(10).name("Phi dien tich").build();
        FeeBatch issued = FeeBatch.builder().id(1).name("Dot 12").period(YearMonth.of(2026, 12))
                .status(FeeBatchStatus.ISSUED).build();
        FeeCollection item = FeeCollection.builder().id(1).household(household).feeType(area)
                .feeBatch(issued).amount(100_000.0).isPaid(false).voided(false).build();

        InvoiceRepository invoices = mock(InvoiceRepository.class);
        AtomicInteger ids = new AtomicInteger(100);
        when(invoices.save(any())).thenAnswer(inv -> {
            Invoice i = inv.getArgument(0);
            if (i.getId() == null) i.setId(ids.incrementAndGet());
            return i;
        });
        when(invoices.findByCode(any())).thenReturn(Optional.empty());
        when(invoices.findById(any())).thenAnswer(inv -> Optional.ofNullable(null));
        when(invoices.existsByFeeBatchIdAndHouseholdIdAndStatusNot(any(), any(), any()))
                .thenReturn(false);
        FeeBatchRepository batches = mock(FeeBatchRepository.class);
        when(batches.findById(1)).thenReturn(Optional.of(issued));
        HouseholdRepository households = mock(HouseholdRepository.class);
        when(households.findById(1)).thenReturn(Optional.of(household));
        FeeCollectionRepository collections = mock(FeeCollectionRepository.class);
        when(collections.findAllByFeeBatchId(1)).thenReturn(List.of(item));
        PaymentRecordRepository payments = mock(PaymentRecordRepository.class);
        when(payments.findAllByInvoiceId(any())).thenReturn(List.of());
        when(payments.existsByInvoiceIdAndStatus(any(), any())).thenReturn(false);
        QrTransactionRepository qrs = mock(QrTransactionRepository.class);
        when(qrs.findAllByInvoiceIdAndStatusIn(any(), any())).thenReturn(List.of());
        PaymentItemRepository paymentItems = mock(PaymentItemRepository.class);
        when(paymentItems.findAllByPaymentId(any())).thenReturn(List.of());
        HistoryRecordService history = mock(HistoryRecordService.class);
        InvoiceService service = new InvoiceService(invoices, batches, households, collections, payments,
                paymentItems, qrs, mock(AccountScope.class), mock(DonationRepository.class), history);

        var created = service.create(new CreateInvoiceRequest(1, 1));
        verify(history).recordAction(eq("Invoice"), eq(created.id()), eq("CREATE"),
                contains("totalAmount: -> 100000.0"));
        when(invoices.findById(created.id())).thenReturn(Optional.of(
                Invoice.builder().id(created.id()).code(created.code()).feeBatch(issued)
                        .household(household).status(InvoiceStatus.UNPAID).totalAmount(100_000.0).build()));
        // cancel load() reads the stored entity; rebuild with the same id through the mock answer below.
        Invoice stored = Invoice.builder().id(created.id()).code(created.code()).feeBatch(issued)
                .household(household).status(InvoiceStatus.UNPAID).totalAmount(100_000.0).build();
        when(invoices.findById(created.id())).thenReturn(Optional.of(stored));
        service.cancel(created.id(), new CancelInvoiceRequest("lap nham ho"));
        verify(history).recordAction(eq("Invoice"), eq(created.id()), eq("CANCEL"),
                contains("lap nham ho"));
    }

    // ---------- NV04: PaymentService (UC041) ----------

    @Test
    void uc041CashPaymentAndCancellationRecordHistory() {
        Household household = Household.builder().id(1).householdCode("HH01").build();
        FeeType area = FeeType.builder().id(10).name("Phi dien tich").build();
        FeeBatch issued = FeeBatch.builder().id(1).period(YearMonth.of(2026, 12))
                .status(FeeBatchStatus.ISSUED).build();
        Invoice invoice = Invoice.builder().id(5).code("HD-5").feeBatch(issued).household(household)
                .status(InvoiceStatus.UNPAID).totalAmount(100_000.0).build();
        FeeCollection item = FeeCollection.builder().id(1).household(household).feeType(area)
                .feeBatch(issued).amount(100_000.0).isPaid(false).voided(false).build();

        InvoiceRepository invoices = mock(InvoiceRepository.class);
        when(invoices.findById(5)).thenReturn(Optional.of(invoice));
        when(invoices.save(any())).thenAnswer(inv -> inv.getArgument(0));
        PaymentRecordRepository payments = mock(PaymentRecordRepository.class);
        AtomicInteger ids = new AtomicInteger(50);
        List<PaymentRecord> paymentStore = new ArrayList<>();
        when(payments.save(any())).thenAnswer(inv -> {
            PaymentRecord p = inv.getArgument(0);
            if (p.getId() == null) p.setId(ids.incrementAndGet());
            paymentStore.add(p);
            return p;
        });
        when(payments.findById(any())).thenAnswer(inv -> paymentStore.stream()
                .filter(p -> p.getId().equals(inv.getArgument(0))).findFirst());
        PaymentItemRepository paymentItems = mock(PaymentItemRepository.class);
        List<PaymentItem> itemStore = new ArrayList<>();
        when(paymentItems.save(any())).thenAnswer(inv -> {
            PaymentItem i = inv.getArgument(0);
            itemStore.add(i);
            return i;
        });
        when(paymentItems.findAllByPaymentId(any())).thenAnswer(inv -> itemStore.stream()
                .filter(i -> i.getPayment() != null && i.getPayment().getId() != null
                        && i.getPayment().getId().equals(inv.getArgument(0))).toList());
        FeeCollectionRepository collections = mock(FeeCollectionRepository.class);
        when(collections.findById(1)).thenReturn(Optional.of(item));
        when(collections.markPaidIfUnpaid(any(), any(), any(), any())).thenAnswer(inv ->
                item.getId().equals(inv.getArgument(0)) && !Boolean.TRUE.equals(item.getIsPaid()) ? 1 : 0);
        when(collections.findAllByFeeBatchId(1)).thenReturn(List.of(item));
        when(collections.save(any())).thenAnswer(inv -> inv.getArgument(0));
        HistoryRecordService history = mock(HistoryRecordService.class);
        PaymentService service = new PaymentService(invoices, payments, paymentItems, collections, history);

        var payment = service.recordCash(5, List.of(1));
        verify(history).recordAction(eq("PaymentRecord"), eq(payment.id()), eq("RECORD_PAYMENT"),
                contains("method: -> CASH"));

        service.cancelPayment(payment.id(), new CancelPaymentRequest("nộp nhầm", null, null));
        verify(history).recordAction(eq("PaymentRecord"), eq(payment.id()), eq("CANCEL_PAYMENT"),
                contains("nộp nhầm"));
    }

    // ---------- NV04: QrPaymentService (UC042) ----------

    @Test
    void uc042QrCreateAndConfirmRecordHistory() {
        Household household = Household.builder().id(1).householdCode("HH01").build();
        FeeType area = FeeType.builder().id(10).name("Phi dien tich").build();
        FeeBatch issued = FeeBatch.builder().id(1).period(YearMonth.of(2026, 12))
                .status(FeeBatchStatus.ISSUED).build();
        Invoice invoice = Invoice.builder().id(5).code("HD-5").feeBatch(issued).household(household)
                .status(InvoiceStatus.UNPAID).totalAmount(100_000.0).build();
        FeeCollection item = FeeCollection.builder().id(1).household(household).feeType(area)
                .feeBatch(issued).amount(100_000.0).isPaid(false).voided(false).build();

        InvoiceRepository invoices = mock(InvoiceRepository.class);
        when(invoices.findById(5)).thenReturn(Optional.of(invoice));
        FeeCollectionRepository collections = mock(FeeCollectionRepository.class);
        when(collections.findAllByFeeBatchId(1)).thenReturn(List.of(item));
        QrTransactionRepository qrs = mock(QrTransactionRepository.class);
        when(qrs.findAllByInvoiceIdAndStatusIn(any(), any())).thenReturn(List.of());
        AtomicInteger ids = new AtomicInteger(0);
        List<QrTransaction> qrStore = new ArrayList<>();
        when(qrs.save(any())).thenAnswer(inv -> {
            QrTransaction q = inv.getArgument(0);
            if (q.getId() == null) q.setId(ids.incrementAndGet());
            if (!qrStore.contains(q)) qrStore.add(q);
            return q;
        });
        when(qrs.findById(any())).thenAnswer(inv -> qrStore.stream()
                .filter(q -> q.getId().equals(inv.getArgument(0))).findFirst());
        PaymentService payments = mock(PaymentService.class);
        when(payments.applyToInvoice(any(), any(), eq(PaymentMethod.QR), any()))
                .thenReturn(PaymentRecord.builder().id(77).build());
        HistoryRecordService history = mock(HistoryRecordService.class);
        QrPaymentService service = new QrPaymentService(qrs, invoices, collections,
                mock(DonationRepository.class), payments, mock(AccountScope.class), history);

        var created = service.createForInvoice(5);
        verify(history).recordAction(eq("QrTransaction"), eq(created.id()), eq("CREATE_QR"),
                contains("invoiceId: -> 5"));

        service.confirm(created.id(), new QrConfirmRequest(true, LocalDateTime.now(), "TX-1"));
        verify(history).recordAction(eq("QrTransaction"), eq(created.id()), eq("CONFIRM_QR"),
                contains("status: -> APPLIED"));
    }

    // ---------- NV05: ParkingSlotService (UC049) ----------

    @Test
    void uc049ParkingSlotLifecycleRecordsHistory() {
        ParkingSlotRepository slots = mock(ParkingSlotRepository.class);
        VehicleRepository vehicles = mock(VehicleRepository.class);
        when(vehicles.findAllByParkingSlotId(any())).thenReturn(List.of());
        when(slots.existsByCodeIgnoreCase(any())).thenReturn(false);
        when(slots.save(any())).thenAnswer(inv -> {
            ParkingSlot s = inv.getArgument(0);
            if (s.getId() == null) s.setId(11);
            return s;
        });
        HistoryRecordService history = mock(HistoryRecordService.class);
        ParkingSlotService service = new ParkingSlotService(slots, vehicles, history);

        service.create(new ParkingSlotRequest("A1", "Tang B1", "Gan cua"));
        verify(history).recordAction(eq("ParkingSlot"), eq(11), eq("CREATE"), contains("code: -> A1"));

        ParkingSlot slot = ParkingSlot.builder().id(11).code("A1").area("Tang B1")
                .description("Gan cua").stopped(false).everAssigned(false).build();
        when(slots.findById(11)).thenReturn(Optional.of(slot));
        service.update(11, new ParkingSlotRequest("A1", "Tang B2", "Gan thang may"));
        verify(history).recordAction(eq("ParkingSlot"), eq(11), eq("UPDATE"),
                contains("Tang B1 -> Tang B2"));

        service.stopUsing(11);
        verify(history).recordAction(eq("ParkingSlot"), eq(11), eq("STOP_USING"),
                contains("stopped: false -> true"));
    }
}
