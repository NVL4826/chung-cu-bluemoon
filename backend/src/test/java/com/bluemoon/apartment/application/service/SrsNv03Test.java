package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.CreateFeeBatchRequest;
import com.bluemoon.apartment.api.request.FeeBatchTypeRequest;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeBatchType;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchTypeRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.FeeTypeRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;
import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;
import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Đối chiếu SRS NV03 (+UC043/044 NV04): đợt thu nhiều đợt/kỳ, xem trước, phát hành snapshot, thay thế, đăng ký đóng góp. */
class SrsNv03Test {

    /** Fake in-memory qua Mockito Answer cho các repository của FeeBatchService. */
    private static class Fixture {
        final List<FeeBatch> batches = new ArrayList<>();
        final List<FeeBatchType> batchTypes = new ArrayList<>();
        final List<FeeCollection> collections = new ArrayList<>();
        final AtomicInteger batchIds = new AtomicInteger(1);
        final AtomicInteger typeIds = new AtomicInteger(1);
        final AtomicInteger collectionIds = new AtomicInteger(1);

        final Household household = Household.builder().id(1).householdCode("HH01")
                .apartmentNumber("A-101").areaM2(50.0).ownerName("Legacy Owner")
                .status(HouseholdStatus.ACTIVE).build();
        final Household ended = Household.builder().id(2).householdCode("HH02")
                .apartmentNumber("A-102").areaM2(80.0).status(HouseholdStatus.ENDED).build();
        final FeeType areaFee = FeeType.builder().id(10).name("Area fee").active(true).build();
        final FeeType flatFee = FeeType.builder().id(11).name("Flat fee").active(true).build();

        final FeeBatchService service;

        Fixture() {
            FeeBatchRepository batchRepo = mock(FeeBatchRepository.class);
            FeeBatchTypeRepository typeRepo = mock(FeeBatchTypeRepository.class);
            FeeTypeRepository feeTypeRepo = mock(FeeTypeRepository.class);
            FeeCollectionRepository collectionRepo = mock(FeeCollectionRepository.class);
            HouseholdRepository householdRepo = mock(HouseholdRepository.class);
            ResidentRepository residentRepo = mock(ResidentRepository.class);
            VehicleRepository vehicleRepo = mock(VehicleRepository.class);

            when(batchRepo.save(any())).thenAnswer(inv -> {
                FeeBatch b = inv.getArgument(0);
                if (b.getId() == null) b.setId(batchIds.getAndIncrement());
                batches.add(b);
                return b;
            });
            when(batchRepo.findById(any())).thenAnswer(inv -> batches.stream()
                    .filter(b -> b.getId().equals(inv.getArgument(0))).findFirst());
            when(typeRepo.save(any())).thenAnswer(inv -> {
                FeeBatchType t = inv.getArgument(0);
                if (t.getId() == null) t.setId(typeIds.getAndIncrement());
                batchTypes.add(t);
                return t;
            });
            when(typeRepo.findAllByFeeBatchId(any())).thenAnswer(inv -> batchTypes.stream()
                    .filter(t -> t.getFeeBatch().getId().equals(inv.getArgument(0))).toList());
            when(feeTypeRepo.findById(any())).thenAnswer(inv -> {
                int id = inv.getArgument(0);
                return Optional.ofNullable(id == 10 ? areaFee : id == 11 ? flatFee : null);
            });
            when(collectionRepo.save(any())).thenAnswer(inv -> {
                FeeCollection c = inv.getArgument(0);
                if (c.getId() == null) c.setId(collectionIds.getAndIncrement());
                if (!collections.contains(c)) collections.add(c);
                return c;
            });
            when(collectionRepo.findAllByFeeBatchId(any())).thenAnswer(inv -> collections.stream()
                    .filter(c -> c.getFeeBatch() != null && c.getFeeBatch().getId().equals(inv.getArgument(0)))
                    .toList());
            when(collectionRepo.findAllByHouseholdIdAndFeeTypeIdAndYearMonthAndVoidedIsFalse(
                    any(), any(), any())).thenAnswer(inv -> collections.stream()
                    .filter(c -> c.getHousehold().getId().equals(inv.getArgument(0))
                            && c.getFeeType().getId().equals(inv.getArgument(1))
                            && c.getYearMonth().equals(inv.getArgument(2))
                            && !Boolean.TRUE.equals(c.getVoided()))
                    .toList());
            when(householdRepo.findAll()).thenReturn(List.of(household, ended));
            when(householdRepo.findById(any())).thenAnswer(inv -> {
                int id = inv.getArgument(0);
                return Optional.ofNullable(id == 1 ? household : id == 2 ? ended : null);
            });
            when(residentRepo.findAllByHouseholdId(any())).thenReturn(List.of(
                    Resident.builder().id(9).fullName("Head An").isOwner(true).build()));
            when(vehicleRepo.findAllByHouseholdId(any())).thenReturn(List.of());

            this.service = new FeeBatchService(batchRepo, typeRepo, feeTypeRepo, collectionRepo,
                    householdRepo, residentRepo, vehicleRepo);
        }

        CreateFeeBatchRequest request(YearMonth period) {
            return new CreateFeeBatchRequest("May", period, LocalDate.of(2026, 5, 15), List.of(
                    new FeeBatchTypeRequest(10, FeeCalculationType.PER_AREA, 10_000L, null),
                    new FeeBatchTypeRequest(11, FeeCalculationType.PER_HOUSEHOLD, 0L, null)));
        }
    }

    @Test
    void previewRoundsSkipsZeroAndEndedHouseholdsThenIssueSnapshots() {
        Fixture f = new Fixture();
        var draft = f.service.createDraft(f.request(YearMonth.of(2026, 5)));
        assertEquals(FeeBatchStatus.DRAFT, draft.status());

        var preview = f.service.preview(draft.id());
        // Chỉ hộ ACTIVE; PER_AREA 50m2 x 10.000 = 500.000; PER_HOUSEHOLD 0₫ không sinh dòng.
        assertEquals(1, preview.rows().size());
        assertEquals(500_000L, preview.totalAmountVnd());
        assertTrue(preview.conflicts().isEmpty());
        assertTrue(f.collections.isEmpty());

        var issued = f.service.issue(draft.id());
        assertEquals(FeeBatchStatus.ISSUED, issued.status());
        assertEquals(1, f.collections.size());
        FeeCollection item = f.collections.get(0);
        assertEquals("A-101", item.getSnapshotApartmentNumber());
        assertEquals("Head An", item.getSnapshotHeadName());
        assertEquals(50.0, item.getSnapshotAreaM2());
        assertEquals(LocalDate.of(2026, 5, 15), item.getDueDate());
        assertFalse(item.getVoided());
    }

    @Test
    void secondBatchSamePeriodConflictsAndAreaPriceCapEnforced() {
        Fixture f = new Fixture();
        var first = f.service.createDraft(f.request(YearMonth.of(2026, 5)));
        f.service.issue(first.id());

        var second = f.service.createDraft(f.request(YearMonth.of(2026, 5)));
        var preview = f.service.preview(second.id());
        assertFalse(preview.conflicts().isEmpty());
        assertThrows(InvalidRequestException.class, () -> f.service.issue(second.id()));

        assertThrows(InvalidRequestException.class, () -> f.service.createDraft(
                new CreateFeeBatchRequest("X", YearMonth.of(2026, 6), null, List.of(
                        new FeeBatchTypeRequest(10, FeeCalculationType.PER_AREA, 10_000_001L, null)))));
    }

    @Test
    void replaceVoidsOnlyUnpaidItemsAndCancelDraftIsDistinctFromClosed() {
        Fixture f = new Fixture();
        var draft = f.service.createDraft(f.request(YearMonth.of(2026, 5)));
        f.service.issue(draft.id());

        var paid = f.collections.get(0);
        paid.setIsPaid(true);

        var replacement = f.service.replace(draft.id());
        assertEquals(FeeBatchStatus.DRAFT, replacement.status());
        assertEquals(draft.id(), replacement.replacesBatchId());
        assertFalse(paid.getVoided()); // đã nộp giữ nguyên

        // Đợt thứ hai (không khoản vì hộ duy nhất đã... khoản đã nộp nên batch mới không xung đột khoản chưa nộp)
        var secondDraft = f.service.createDraft(f.request(YearMonth.of(2026, 7)));
        var cancelled = f.service.cancelDraft(secondDraft.id());
        assertEquals(FeeBatchStatus.DRAFT_CANCELLED, cancelled.status());

        // Khoản đã nộp giữ ở đợt cũ không sinh lại ở đợt thay thế.
        int collectionsBefore = f.collections.size();
        f.service.issue(replacement.id());
        assertEquals(collectionsBefore, f.collections.size());
        var closed = f.service.close(replacement.id());
        assertEquals(FeeBatchStatus.CLOSED, closed.status());
    }

    @Test
    void replaceVoidsUnpaidItem() {
        Fixture f = new Fixture();
        var draft = f.service.createDraft(f.request(YearMonth.of(2026, 5)));
        f.service.issue(draft.id());
        var replacement = f.service.replace(draft.id());
        assertTrue(f.collections.get(0).getVoided());
        assertEquals(FeeBatchStatus.CLOSED, f.batches.get(0).getStatus());
        assertEquals(replacement.id(), f.batches.get(0).getReplacedByBatchId());
        // Đợt thay thế phát hành lại được vì khoản vô hiệu không còn tính trùng.
        var issued = f.service.issue(replacement.id());
        assertEquals(FeeBatchStatus.ISSUED, issued.status());
    }

    // ---------- Donation registration (UC043/044) ----------

    @Test
    void donationRegistrationLifecycleRespectingClosedCampaign() {
        DonationRepository donations = mock(DonationRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        DonationCampaignRepository campaigns = mock(DonationCampaignRepository.class);
        DonationService service = new DonationService(donations, households, campaigns,
                mock(com.bluemoon.apartment.domain.repository.QrTransactionRepository.class),
                mock(HistoryRecordService.class));

        DonationCampaign campaign = DonationCampaign.builder().id(3).name("Trees")
                .startDate(LocalDate.now().minusDays(1)).endDate(LocalDate.now().plusDays(5))
                .status(DonationCampaignStatus.OPEN).build();
        Household household = Household.builder().id(1).householdCode("HH01")
                .status(HouseholdStatus.ACTIVE).build();
        when(campaigns.findById(3)).thenReturn(Optional.of(campaign));
        when(households.findById(1)).thenReturn(Optional.of(household));
        when(donations.findAllByDonationCampaignIdAndHouseholdIdAndRegistrationStatusIn(any(), any(), any()))
                .thenReturn(List.of());
        List<Donation> saved = new ArrayList<>();
        when(donations.save(any())).thenAnswer(inv -> {
            Donation d = inv.getArgument(0);
            d.setId(42);
            saved.add(d);
            return d;
        });
        when(donations.findById(42)).thenAnswer(inv -> saved.stream().findFirst());

        var registered = service.register(3, 1, 50_000L);
        assertEquals(DonationRegistrationStatus.REGISTERED, registered.registrationStatus());

        // Đợt đóng: vẫn nộp tiếp khoản đã đăng ký, nhưng không hủy đăng ký
        campaign.setStatus(DonationCampaignStatus.CLOSED);
        assertThrows(InvalidRequestException.class, () -> service.cancelRegistration(42));
        var paid = service.payRegistered(42);
        assertEquals(DonationRegistrationStatus.PAID, paid.registrationStatus());
        assertEquals(LocalDate.now(), paid.donationDate());
        assertThrows(InvalidRequestException.class, () -> service.payRegistered(42));
    }

    @Test
    void donationTypeStopApplyingBlocksUpdate() {
        com.bluemoon.apartment.domain.repository.DonationTypeRepository repo =
                mock(com.bluemoon.apartment.domain.repository.DonationTypeRepository.class);
        DonationTypeService service = new DonationTypeService(repo);
        DonationTypeAmountHolder holder = new DonationTypeAmountHolder();
        when(repo.findByNameIgnoreCase("Trees")).thenReturn(Optional.empty());
        when(repo.save(any())).thenAnswer(inv -> holder.save(inv.getArgument(0)));

        var created = service.create(new com.bluemoon.apartment.api.request.DonationTypeRequest("Trees", "green"));
        assertTrue(created.active());
        when(repo.findById(1)).thenReturn(Optional.of(holder.type));
        service.stopApplying(1);
        assertThrows(InvalidRequestException.class, () -> service.update(1,
                new com.bluemoon.apartment.api.request.DonationTypeRequest("Trees 2", "x")));
    }

    /** Giữ entity DonationType đã lưu trong test để stub findById. */
    private static class DonationTypeAmountHolder {
        com.bluemoon.apartment.domain.entity.DonationType type;

        Object save(Object arg) {
            type = (com.bluemoon.apartment.domain.entity.DonationType) arg;
            type.setId(1);
            return type;
        }
    }
}
