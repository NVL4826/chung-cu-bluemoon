package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.CreateFeeBatchRequest;
import com.bluemoon.apartment.api.request.CreateResidentAccountRequest;
import com.bluemoon.apartment.api.request.DonationCampaignRequest;
import com.bluemoon.apartment.api.request.DonationTypeRequest;
import com.bluemoon.apartment.api.request.FeeBatchTypeRequest;
import com.bluemoon.apartment.api.request.FeeTypeRequest;
import com.bluemoon.apartment.api.request.OwnershipRequest;
import com.bluemoon.apartment.api.request.PopulationChangeRequest;
import com.bluemoon.apartment.api.request.ProfileUpdateRequest;
import com.bluemoon.apartment.api.request.ResidentRequest;
import com.bluemoon.apartment.api.request.UpdateHouseholdContactRequest;
import com.bluemoon.apartment.api.request.VehicleRequest;
import com.bluemoon.apartment.application.auth.AuthService;
import com.bluemoon.apartment.application.mail.MailGateway;
import com.bluemoon.apartment.common.error.DuplicateDataException;
import com.bluemoon.apartment.common.error.OptimisticLockConflictException;
import com.bluemoon.apartment.common.security.SessionService;
import com.bluemoon.apartment.common.security.TokenProvider;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.DonationType;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Invoice;
import com.bluemoon.apartment.domain.entity.Ownership;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.entity.Vehicle;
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
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.QrTransactionRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;
import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;
import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.InvoiceStatus;
import com.bluemoon.apartment.domain.vocabulary.OwnerType;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import com.bluemoon.apartment.domain.vocabulary.VehicleStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Đợt C2 lộ trình 54 UC PARTIAL: optimistic lock (mục 5.2) — xung đột phiên bản + race đường tiền UC041 + kiểm lại trước lưu. */
class SrsPlanWaveC2Test {

    // ---------- UC041: race nộp trùng được claim nguyên tử chặn ----------

    @Test
    void uc041ConcurrentClaimLoserIsRejectedWithoutCreatingPayment() {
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
        PaymentRecordRepository payments = mock(PaymentRecordRepository.class);
        FeeCollectionRepository collections = mock(FeeCollectionRepository.class);
        when(collections.findById(1)).thenReturn(Optional.of(item));
        // Khoản đã bị giao dịch đồng thời khác nhận trước (claim nguyên tử trả 0) dù trong bộ nhớ vẫn chưa nộp.
        when(collections.markPaidIfUnpaid(any(), any(), any(), any())).thenReturn(0);
        PaymentService service = new PaymentService(invoices, payments,
                mock(PaymentItemRepository.class), collections, mock(HistoryRecordService.class));

        assertThrows(OptimisticLockConflictException.class,
                () -> service.recordCash(5, List.of(1)));
        verify(payments, never()).save(any());
    }

    @Test
    void uc041FirstClaimWinsAndCreatesExactlyOnePayment() {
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
        when(payments.save(any())).thenAnswer(inv -> {
            var p = (com.bluemoon.apartment.domain.entity.PaymentRecord) inv.getArgument(0);
            p.setId(50);
            return p;
        });
        PaymentItemRepository paymentItems = mock(PaymentItemRepository.class);
        when(paymentItems.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(paymentItems.findAllByPaymentId(any())).thenReturn(List.of());
        FeeCollectionRepository collections = mock(FeeCollectionRepository.class);
        when(collections.findById(1)).thenReturn(Optional.of(item));
        when(collections.findAllByFeeBatchId(1)).thenReturn(List.of(item));
        when(collections.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(collections.markPaidIfUnpaid(any(), any(), any(), any())).thenReturn(1);
        PaymentService service = new PaymentService(invoices, payments, paymentItems, collections,
                mock(HistoryRecordService.class));

        var payment = service.recordCash(5, List.of(1));
        assertEquals(50, payment.id());
        verify(payments, org.mockito.Mockito.times(1)).save(any());
        verify(collections).markPaidIfUnpaid(org.mockito.ArgumentMatchers.eq(1), any(), any(), any());
    }

    // ---------- UC028/UC031/UC038/UC034/UC013: guard phiên bản ở các service danh mục/đợt ----------

    @Test
    void uc028FeeTypeUpdateRejectsStaleVersion() {
        FeeTypeRepository feeTypes = mock(FeeTypeRepository.class);
        FeeType feeType = FeeType.builder().id(10).name("Phi dien tich").active(true).version(3)
                .calculationType(FeeCalculationType.PER_AREA).build();
        when(feeTypes.findById(10)).thenReturn(Optional.of(feeType));
        FeeTypeService service = new FeeTypeService(feeTypes, mock(FeeCollectionRepository.class),
                mock(HistoryRecordService.class), mock(FeeBatchTypeRepository.class));

        assertThrows(OptimisticLockConflictException.class, () -> service.update(10,
                new FeeTypeRequest("Phi dien tich", "moi", FeeCalculationType.PER_AREA, 2)));
        verify(feeTypes, never()).save(any());

        when(feeTypes.save(any())).thenAnswer(inv -> inv.getArgument(0));
        service.update(10, new FeeTypeRequest("Phi dien tich", "moi", FeeCalculationType.PER_AREA, 3));
        verify(feeTypes, org.mockito.Mockito.times(1)).save(feeType);
    }

    @Test
    void uc031DonationTypeUpdateRejectsStaleVersionAndUc030CreateRechecksName() {
        DonationTypeRepository types = mock(DonationTypeRepository.class);
        DonationTypeService service = new DonationTypeService(types,
                mock(DonationCampaignRepository.class), mock(HistoryRecordService.class));

        DonationType existing = DonationType.builder().id(3).name("Quy A").description("old")
                .active(true).version(2).build();
        when(types.findById(3)).thenReturn(Optional.of(existing));
        assertThrows(OptimisticLockConflictException.class, () -> service.update(3,
                new DonationTypeRequest("Quy B", "new", 1)));
        verify(types, never()).save(any());

        // UC030: tên trống ở lần kiểm đầu nhưng đã tồn tại khi kiểm lại ngay trước lưu.
        when(types.findByNameIgnoreCase("Quy C"))
                .thenReturn(Optional.empty(), Optional.of(DonationType.builder().id(9).name("Quy C").build()));
        var duplicate = assertThrows(DuplicateDataException.class,
                () -> service.create(new DonationTypeRequest("Quy C", "mo ta")));
        assertEquals("Donation type with this name already exists", duplicate.getMessage());
        verify(types, never()).save(any());
    }

    @Test
    void uc038DonationCampaignUpdateRejectsStaleVersion() {
        DonationCampaignRepository campaigns = mock(DonationCampaignRepository.class);
        DonationCampaign campaign = DonationCampaign.builder().id(4).name("Dot A")
                .startDate(LocalDate.of(2026, 1, 1)).endDate(LocalDate.of(2026, 12, 31))
                .status(DonationCampaignStatus.OPEN).version(7).build();
        when(campaigns.findById(4)).thenReturn(Optional.of(campaign));
        DonationCampaignService service = new DonationCampaignService(campaigns,
                mock(DonationRepository.class), mock(DonationTypeRepository.class),
                mock(HistoryRecordService.class));

        assertThrows(OptimisticLockConflictException.class, () -> service.update(4,
                new DonationCampaignRequest("Dot A", "mo ta", LocalDate.of(2026, 1, 1),
                        LocalDate.of(2026, 12, 31), 1_000_000.0, null, 6)));
        verify(campaigns, never()).save(any());
    }

    @Test
    void uc034FeeBatchUpdateDraftRejectsStaleVersion() {
        FeeBatchRepository batches = mock(FeeBatchRepository.class);
        FeeBatch draft = FeeBatch.builder().id(1).name("Dot nhap").period(YearMonth.of(2026, 12))
                .dueDate(LocalDate.now().plusDays(10)).status(FeeBatchStatus.DRAFT).version(5).build();
        when(batches.findById(1)).thenReturn(Optional.of(draft));
        FeeBatchService service = new FeeBatchService(batches, mock(FeeBatchTypeRepository.class),
                mock(FeeBatchHouseholdAmountRepository.class), mock(FeeTypeRepository.class),
                mock(FeeCollectionRepository.class), mock(HouseholdRepository.class),
                mock(ResidentRepository.class), mock(VehicleRepository.class),
                mock(HistoryRecordService.class));

        assertThrows(OptimisticLockConflictException.class, () -> service.updateDraft(1,
                new CreateFeeBatchRequest("Dot nhap 2", null, YearMonth.of(2026, 12),
                        LocalDate.now().plusDays(10),
                        List.of(new FeeBatchTypeRequest(10, 5_000L, null, null, null)), 4)));
        verify(batches, never()).save(any());
    }

    @Test
    void uc013ApartmentUpdateRejectsStaleVersion() {
        ApartmentRepository apartments = mock(ApartmentRepository.class);
        OwnershipRepository ownerships = mock(OwnershipRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        Apartment apartment = Apartment.builder().id(7).code("CH-1").apartmentNumber("A-101")
                .floor(1).type("Studio").areaM2(45.0).version(4).build();
        when(apartments.findById(7)).thenReturn(Optional.of(apartment));
        ApartmentService service = new ApartmentService(apartments, ownerships, households,
                mock(HistoryRecordService.class));

        assertThrows(OptimisticLockConflictException.class, () -> service.update(7,
                new com.bluemoon.apartment.api.request.ApartmentRequest("A-101", 1, "Studio", 45.0,
                        null, null, 3)));
        verify(apartments, never()).save(any());
    }

    @Test
    void uc013OwnershipUpdateRejectsStaleVersion() {
        ApartmentRepository apartments = mock(ApartmentRepository.class);
        OwnershipRepository ownerships = mock(OwnershipRepository.class);
        Apartment apartment = Apartment.builder().id(7).code("CH-1").apartmentNumber("A-101").build();
        Ownership ownership = Ownership.builder().id(31).apartment(apartment)
                .ownerType(OwnerType.INDIVIDUAL).name("Nguyen Van A")
                .startDate(LocalDate.of(2026, 1, 1)).version(2).build();
        when(ownerships.findById(31)).thenReturn(Optional.of(ownership));
        ApartmentService service = new ApartmentService(apartments, ownerships,
                mock(HouseholdRepository.class), mock(HistoryRecordService.class));

        assertThrows(OptimisticLockConflictException.class, () -> service.updateOwnership(7, 31,
                new OwnershipRequest(OwnerType.INDIVIDUAL, "Nguyen Van A", null, null,
                        LocalDate.of(2026, 1, 1), 1)));
        verify(ownerships, never()).save(any());
    }

    // ---------- UC003/UC008/UC009/UC048: guard ở hồ sơ/hộ/biến động/phương tiện ----------

    @Test
    void uc003ResidentUpdateRejectsStaleVersion() {
        ResidentRepository residents = mock(ResidentRepository.class);
        Household household = Household.builder().id(1).householdCode("HH01").build();
        Resident resident = Resident.builder().id(50).household(household).fullName("Nguyen Van A")
                .dateOfBirth(LocalDate.of(1990, 1, 1)).gender(Gender.MALE)
                .relationshipWithOwner(RelationshipType.OTHER).isOwner(false).version(9).build();
        when(residents.findById(50)).thenReturn(Optional.of(resident));
        ResidentService service = new ResidentService(residents, mock(HouseholdRepository.class),
                mock(PopulationChangeRepository.class), mock(HistoryRecordService.class));

        assertThrows(OptimisticLockConflictException.class, () -> service.update(50,
                new ResidentRequest(1, "Nguyen Van A", LocalDate.of(1990, 1, 1), Gender.MALE, null,
                        RelationshipType.OTHER, false, "0901234567", null, 8)));
        verify(residents, never()).save(any());
    }

    @Test
    void uc008HouseholdContactUpdateRejectsStaleVersion() {
        HouseholdRepository households = mock(HouseholdRepository.class);
        Household household = Household.builder().id(1).householdCode("HH01")
                .status(HouseholdStatus.ACTIVE).phoneNumber("0901234567").version(3).build();
        when(households.findById(1)).thenReturn(Optional.of(household));
        HouseholdService service = new HouseholdService(households, mock(ResidentRepository.class),
                mock(DonationRepository.class), mock(FeeCollectionRepository.class),
                mock(PopulationChangeRepository.class), mock(ApartmentRepository.class),
                mock(HistoryRecordService.class));

        assertThrows(OptimisticLockConflictException.class, () -> service.update(1,
                new UpdateHouseholdContactRequest("0912345678", null, 2)));
        verify(households, never()).save(any());
    }

    @Test
    void uc009PopulationChangeRejectsStaleResidentVersion() {
        ResidentRepository residents = mock(ResidentRepository.class);
        Household household = Household.builder().id(1).householdCode("HH01")
                .status(HouseholdStatus.ACTIVE).build();
        Resident resident = Resident.builder().id(50).household(household).fullName("Tam tru")
                .dateOfBirth(LocalDate.of(1990, 1, 1)).version(6).build();
        when(residents.findById(50)).thenReturn(Optional.of(resident));
        PopulationChangeService service = new PopulationChangeService(
                mock(PopulationChangeRepository.class), residents, mock(HouseholdRepository.class),
                mock(HistoryRecordService.class));

        assertThrows(OptimisticLockConflictException.class, () -> service.create(
                new PopulationChangeRequest(50, 1, ChangeType.TEMPORARY_RESIDENCE,
                        LocalDate.now().minusDays(1), LocalDate.now().plusDays(20), "ly do", null, null, 5)));
    }

    @Test
    void uc048VehicleUpdateRejectsStaleVersion() {
        VehicleRepository vehicles = mock(VehicleRepository.class);
        Vehicle vehicle = Vehicle.builder().id(2).licensePlate("29A88888").version(4)
                .status(VehicleStatus.SENDING).build();
        when(vehicles.findById(2)).thenReturn(Optional.of(vehicle));
        VehicleService service = new VehicleService(vehicles, mock(HouseholdRepository.class),
                mock(ParkingSlotRepository.class), mock(FeeCollectionRepository.class),
                mock(AppUserRepository.class), mock(ResidencyService.class),
                mock(HistoryRecordService.class));

        assertThrows(OptimisticLockConflictException.class, () -> service.update(2,
                new VehicleRequest(1, "29A88888", VehicleType.CAR, LocalDate.now(), null, null, 3)));
        verify(vehicles, never()).save(any());
    }

    // ---------- UC043/UC022/UC018 ----------

    @Test
    void uc043DonationAmountUpdateRejectsStaleVersion() {
        DonationRepository donations = mock(DonationRepository.class);
        Household household = Household.builder().id(1).householdCode("HH01").build();
        Donation donation = Donation.builder().id(21).household(household)
                .amount(500_000.0).registrationStatus(DonationRegistrationStatus.REGISTERED).version(2)
                .build();
        when(donations.findById(21)).thenReturn(Optional.of(donation));
        DonationService service = new DonationService(donations, mock(HouseholdRepository.class),
                mock(DonationCampaignRepository.class), mock(QrTransactionRepository.class),
                mock(HistoryRecordService.class));

        assertThrows(OptimisticLockConflictException.class,
                () -> service.updateAmountForHousehold(21, 1, 600_000L, 1));
        verify(donations, never()).save(any());
    }

    @Test
    void uc022ProfileUpdateRejectsStaleVersion() {
        AppUserRepository users = mock(AppUserRepository.class);
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
        AppUser user = AppUser.builder().id("u1").username("alice").password(encoder.encode("correct-horse"))
                .name("Alice").phoneNumber("0901234567").roles(Set.of(UserRole.USER))
                .status(AccountStatus.ACTIVE).version(5).build();
        when(users.findByUsername("alice")).thenReturn(Optional.of(user));
        TokenProvider tokens = mock(TokenProvider.class);
        AuthService auth = new AuthService(users, encoder, tokens, mock(MailGateway.class),
                mock(ResidencyService.class), mock(SessionService.class), mock(HistoryRecordService.class));

        assertThrows(OptimisticLockConflictException.class, () -> auth.updateOwnProfile("alice",
                new ProfileUpdateRequest("0912345678", null, null, 4)));
        verify(users, never()).save(any());
    }

    @Test
    void uc062OverdueListRejectsStaleBatchVersion() {
        FeeBatchRepository batches = mock(FeeBatchRepository.class);
        FeeBatch issued = FeeBatch.builder().id(1).name("Dot 12").period(YearMonth.of(2026, 12))
                .dueDate(LocalDate.now().plusDays(5)).status(FeeBatchStatus.ISSUED).version(2).build();
        when(batches.findById(1)).thenReturn(Optional.of(issued));
        StatisticsService service = new StatisticsService(batches, mock(FeeCollectionRepository.class),
                mock(DonationCampaignRepository.class), mock(DonationRepository.class),
                mock(VehicleRepository.class), mock(HistoryRecordService.class));

        assertThrows(OptimisticLockConflictException.class,
                () -> service.overdueList(1, null, false, null, null, 1));
    }

    @Test
    void uc018CreateResidentAccountRechecksExistingAccountBeforeSave() {
        AppUserRepository users = mock(AppUserRepository.class);
        ResidentRepository residents = mock(ResidentRepository.class);
        ResidencyService residency = mock(ResidencyService.class);
        when(residency.isResiding(anyInt())).thenReturn(true);
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        when(encoder.encode(any())).thenReturn("hash");
        UserService service = new UserService(users, encoder, residents, residency,
                mock(HistoryRecordService.class));

        Resident resident = Resident.builder().id(5).fullName("Nguyen Van A")
                .dateOfBirth(LocalDate.of(1990, 1, 1)).build();
        when(residents.findById(5)).thenReturn(Optional.of(resident));
        // Lần kiểm đầu (điều kiện) trống; lần kiểm lại ngay trước lưu phát hiện tài khoản vừa được tạo.
        when(users.existsByResidentIdAndStatusNot(5, AccountStatus.CANCELLED)).thenReturn(false, true);
        when(users.existsByUsername("bobby")).thenReturn(false);

        assertThrows(DuplicateDataException.class,
                () -> service.createResidentAccount(new CreateResidentAccountRequest(5, "bobby")));
        verify(users, never()).save(any());
    }
}
