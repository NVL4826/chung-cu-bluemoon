package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.CreateFeeBatchRequest;
import com.bluemoon.apartment.api.request.FeeBatchTypeRequest;
import com.bluemoon.apartment.api.request.OnBehalfAmountRequest;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeBatchHouseholdAmount;
import com.bluemoon.apartment.domain.entity.FeeBatchType;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.FeeType;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchHouseholdAmountRepository;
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
import com.bluemoon.apartment.domain.vocabulary.VehicleStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Đối chiếu SRS NV03 (+UC043/044 NV04): đợt thu nhiều đợt/kỳ, xem trước, phát hành snapshot, thay thế, đăng ký đóng góp. */
class SrsNv03Test {

    /** Fake in-memory qua Mockito Answer cho các repository của FeeBatchService. */
    private static class Fixture {
        final List<FeeBatch> batches = new ArrayList<>();
        final List<FeeBatchType> batchTypes = new ArrayList<>();
        final List<FeeBatchHouseholdAmount> householdAmounts = new ArrayList<>();
        final List<FeeCollection> collections = new ArrayList<>();
        final List<Vehicle> vehicles = new ArrayList<>();
        final AtomicInteger batchIds = new AtomicInteger(1);
        final AtomicInteger typeIds = new AtomicInteger(1);
        final AtomicInteger householdAmountIds = new AtomicInteger(1);
        final AtomicInteger collectionIds = new AtomicInteger(1);
        final LocalDate dueDate = LocalDate.now().plusDays(30);

        final Household household = Household.builder().id(1).householdCode("HH01")
                .apartmentNumber("A-101").areaM2(50.0).ownerName("Legacy Owner")
                .status(HouseholdStatus.ACTIVE).build();
        final Household ended = Household.builder().id(2).householdCode("HH02")
                .apartmentNumber("A-102").areaM2(80.0).status(HouseholdStatus.ENDED).build();
        final Household secondActive = Household.builder().id(3).householdCode("HH03")
                .apartmentNumber("A-103").areaM2(40.0).status(HouseholdStatus.ACTIVE).build();
        final FeeType areaFee = FeeType.builder().id(10).name("Area fee").active(true)
                .calculationType(FeeCalculationType.PER_AREA).build();
        final FeeType vehicleFee = FeeType.builder().id(11).name("Vehicle fee").active(true)
                .calculationType(FeeCalculationType.PER_VEHICLE).build();
        final FeeType onBehalfFee = FeeType.builder().id(12).name("On-behalf fee").active(true)
                .calculationType(FeeCalculationType.COLLECTION_ON_BEHALF).build();

        final FeeBatchService service;

        Fixture() {
            FeeBatchRepository batchRepo = mock(FeeBatchRepository.class);
            FeeBatchTypeRepository typeRepo = mock(FeeBatchTypeRepository.class);
            FeeBatchHouseholdAmountRepository householdAmountRepo = mock(FeeBatchHouseholdAmountRepository.class);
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
            doAnswer(inv -> {
                batchTypes.removeIf(t -> t.getFeeBatch().getId().equals(inv.getArgument(0)));
                return null;
            }).when(typeRepo).deleteAllByFeeBatchId(any());
            when(householdAmountRepo.save(any())).thenAnswer(inv -> {
                FeeBatchHouseholdAmount a = inv.getArgument(0);
                if (a.getId() == null) a.setId(householdAmountIds.getAndIncrement());
                if (!householdAmounts.contains(a)) householdAmounts.add(a);
                return a;
            });
            when(householdAmountRepo.findAllByFeeBatchTypeId(any())).thenAnswer(inv -> householdAmounts.stream()
                    .filter(a -> a.getFeeBatchType().getId().equals(inv.getArgument(0))).toList());
            doAnswer(inv -> {
                householdAmounts.removeIf(a -> a.getFeeBatchType().getId().equals(inv.getArgument(0)));
                return null;
            }).when(householdAmountRepo).deleteAllByFeeBatchTypeId(any());
            when(feeTypeRepo.findById(any())).thenAnswer(inv -> {
                int id = inv.getArgument(0);
                if (id == 10) return Optional.of(areaFee);
                if (id == 11) return Optional.of(vehicleFee);
                if (id == 12) return Optional.of(onBehalfFee);
                return Optional.empty();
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
            when(householdRepo.findAll()).thenReturn(List.of(household, ended, secondActive));
            when(householdRepo.findById(any())).thenAnswer(inv -> {
                int id = inv.getArgument(0);
                if (id == 1) return Optional.of(household);
                if (id == 2) return Optional.of(ended);
                if (id == 3) return Optional.of(secondActive);
                return Optional.empty();
            });
            when(householdRepo.existsById(any())).thenAnswer(inv -> {
                int id = inv.getArgument(0);
                return id == 1 || id == 2 || id == 3;
            });
            when(residentRepo.findAllByHouseholdId(any())).thenReturn(List.of(
                    Resident.builder().id(9).fullName("Head An").isOwner(true).build()));
            when(vehicleRepo.findAllByHouseholdId(any())).thenAnswer(inv -> vehicles.stream()
                    .filter(v -> v.getHousehold() != null && v.getHousehold().getId().equals(inv.getArgument(0)))
                    .toList());

            this.service = new FeeBatchService(batchRepo, typeRepo, householdAmountRepo, feeTypeRepo,
                    collectionRepo, householdRepo, residentRepo, vehicleRepo);
        }

        CreateFeeBatchRequest request(YearMonth period) {
            return new CreateFeeBatchRequest("May", null, period, dueDate, List.of(
                    new FeeBatchTypeRequest(10, 10_000L, null, null, null),
                    new FeeBatchTypeRequest(11, null, 50_000L, 200_000L, null)));
        }

        void addVehicle(Household household, String plate, VehicleType type, VehicleStatus status) {
            vehicles.add(Vehicle.builder().id(vehicles.size() + 1).household(household)
                    .licensePlate(plate).type(type).status(status)
                    .isActive(status == VehicleStatus.SENDING).build());
        }
    }

    @Test
    void previewRoundsSkipsZeroAndEndedHouseholdsThenIssueSnapshots() {
        Fixture f = new Fixture();
        var draft = f.service.createDraft(f.request(YearMonth.of(2026, 5)));
        assertEquals(FeeBatchStatus.DRAFT, draft.status());

        var preview = f.service.preview(draft.id());
        // Chỉ hộ ACTIVE (HH01, HH03); PER_AREA 50m2 x 10.000 = 500.000 và 40m2 x 10.000 = 400.000;
        // loại theo phương tiện không hộ nào có xe đang gửi nên không sinh dòng.
        assertEquals(2, preview.rows().size());
        assertEquals(900_000L, preview.totalAmountVnd());
        assertTrue(preview.conflicts().isEmpty());
        assertTrue(f.collections.isEmpty());

        var issued = f.service.issue(draft.id());
        assertEquals(FeeBatchStatus.ISSUED, issued.status());
        assertEquals(2, f.collections.size());
        FeeCollection item = f.collections.stream()
                .filter(c -> c.getHousehold().getId().equals(1)).findFirst().orElseThrow();
        assertEquals("A-101", item.getSnapshotApartmentNumber());
        assertEquals("Head An", item.getSnapshotHeadName());
        assertEquals(50.0, item.getSnapshotAreaM2());
        assertEquals(f.dueDate, item.getDueDate());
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
                new CreateFeeBatchRequest("X", null, YearMonth.of(2026, 6), null, List.of(
                        new FeeBatchTypeRequest(10, 10_000_001L, null, null, null)))));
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

        // Khoản đã nộp của HH01 giữ ở đợt cũ không sinh lại; khoản chưa nộp của HH03 bị vô hiệu
        // ở đợt cũ nên đợt thay thế sinh lại đúng một khoản cho HH03.
        int collectionsBefore = f.collections.size();
        f.service.issue(replacement.id());
        assertEquals(collectionsBefore + 1, f.collections.size());
        var regenerated = f.collections.get(f.collections.size() - 1);
        assertEquals(3, regenerated.getHousehold().getId());
        assertFalse(regenerated.getVoided());
        var closed = f.service.close(replacement.id());
        assertEquals(FeeBatchStatus.CLOSED, closed.status());
    }

    @Test
    void replaceVoidsUnpaidItem() {
        Fixture f = new Fixture();
        var draft = f.service.createDraft(f.request(YearMonth.of(2026, 5)));
        f.service.issue(draft.id());
        var replacement = f.service.replace(draft.id());
        // C3 (UC034): tạo nháp thay thế chưa vô hiệu khoản chưa nộp và chưa đóng đợt gốc.
        assertFalse(f.collections.get(0).getVoided());
        assertEquals(FeeBatchStatus.ISSUED, f.batches.get(0).getStatus());
        assertNull(f.batches.get(0).getReplacedByBatchId());
        // Phát hành đợt thay thế mới vô hiệu khoản chưa nộp của đợt gốc và đóng đợt gốc.
        var issued = f.service.issue(replacement.id());
        assertEquals(FeeBatchStatus.ISSUED, issued.status());
        assertTrue(f.collections.stream().filter(c -> c.getFeeBatch().getId().equals(draft.id()))
                .allMatch(c -> c.getVoided()));
        assertEquals(FeeBatchStatus.CLOSED, f.batches.get(0).getStatus());
        assertEquals(replacement.id(), f.batches.get(0).getReplacedByBatchId());
    }

    // ---------- UC033: cấu hình theo cách tính dự kiến của loại ----------

    @Test
    void perVehiclePricingSumsEachVehicleTypeAndSkipsHouseholdsWithoutVehicles() {
        Fixture f = new Fixture();
        f.addVehicle(f.household, "29A-11111", VehicleType.MOTORBIKE, VehicleStatus.SENDING);
        f.addVehicle(f.household, "30A-22222", VehicleType.CAR, VehicleStatus.SENDING);
        f.addVehicle(f.household, "31A-33333", VehicleType.CAR, VehicleStatus.STOPPED);
        f.addVehicle(f.secondActive, "29B-44444", VehicleType.MOTORBIKE, VehicleStatus.SENDING);

        var draft = f.service.createDraft(new CreateFeeBatchRequest("Xe", null, YearMonth.of(2026, 5),
                f.dueDate, List.of(new FeeBatchTypeRequest(11, null, 50_000L, 200_000L, null))));

        var preview = f.service.preview(draft.id());
        assertEquals(2, preview.rows().size());
        var hh01 = preview.rows().stream().filter(r -> r.householdId().equals(1)).findFirst().orElseThrow();
        assertEquals(250_000L, hh01.amountVnd()); // 1 xe máy 50.000 + 1 ô tô 200.000; xe đã ngừng không tính
        assertTrue(hh01.basis().contains("29A-11111"));
        assertTrue(hh01.basis().contains("30A-22222"));
        assertFalse(hh01.basis().contains("31A-33333"));
        var hh03 = preview.rows().stream().filter(r -> r.householdId().equals(3)).findFirst().orElseThrow();
        assertEquals(50_000L, hh03.amountVnd());

        f.service.issue(draft.id());
        assertEquals(2, f.collections.size());
    }

    @Test
    void perVehicleDraftMayMissPriceButIssueRequiresPriceForPresentVehicleType() {
        Fixture f = new Fixture();
        f.addVehicle(f.household, "30A-22222", VehicleType.CAR, VehicleStatus.SENDING);

        // Lưu nháp chưa nhập giá ô tô được; phát hành bị chặn vì có ô tô đang gửi.
        var draft = f.service.createDraft(new CreateFeeBatchRequest("Xe", null, YearMonth.of(2026, 5),
                f.dueDate, List.of(new FeeBatchTypeRequest(11, null, 50_000L, null, null))));
        assertEquals(FeeBatchStatus.DRAFT, draft.status());
        var blocked = assertThrows(InvalidRequestException.class, () -> f.service.issue(draft.id()));
        assertTrue(blocked.getMessage().contains("Car unit price is required"), blocked.getMessage());

        // Không có xe máy đang gửi nào trong snapshot thì không bắt buộc giá xe máy.
        var ok = f.service.createDraft(new CreateFeeBatchRequest("Xe 2", null, YearMonth.of(2026, 6),
                f.dueDate, List.of(new FeeBatchTypeRequest(11, null, null, 200_000L, null))));
        f.service.issue(ok.id());
        assertEquals(1, f.collections.size());
        assertEquals(200_000.0, f.collections.get(0).getAmount());
    }

    @Test
    void onBehalfAmountsApplyPerHouseholdAndBlankMeansNotApplied() {
        Fixture f = new Fixture();
        var draft = f.service.createDraft(new CreateFeeBatchRequest("Thu hộ", null, YearMonth.of(2026, 5),
                f.dueDate, List.of(new FeeBatchTypeRequest(12, null, null, null, List.of(
                        new OnBehalfAmountRequest(1, 123_000L),
                        new OnBehalfAmountRequest(2, 456_000L))))));

        // HH03 không nhập (ô trống) = không áp; HH02 đã kết thúc cư trú bị bỏ qua khi phát hành.
        var preview = f.service.preview(draft.id());
        assertEquals(1, preview.rows().size());
        assertEquals(1, preview.rows().get(0).householdId());
        assertEquals(123_000L, preview.rows().get(0).amountVnd());

        var saved = f.service.getById(draft.id());
        var amounts = saved.types().get(0).onBehalfAmounts();
        assertEquals(2, amounts.size());
        assertEquals(123_000L, amounts.get(0).amountVnd());

        f.service.issue(draft.id());
        assertEquals(1, f.collections.size());
        assertEquals(123_000.0, f.collections.get(0).getAmount());
    }

    @Test
    void onBehalfRejectsZeroOverCapDuplicateAndUnknownHousehold() {
        Fixture f = new Fixture();
        assertThrows(InvalidRequestException.class, () -> f.service.createDraft(
                onBehalfRequest(List.of(new OnBehalfAmountRequest(1, 0L)))));
        assertThrows(InvalidRequestException.class, () -> f.service.createDraft(
                onBehalfRequest(List.of(new OnBehalfAmountRequest(1, 100_000_001L)))));
        assertThrows(InvalidRequestException.class, () -> f.service.createDraft(
                onBehalfRequest(List.of(new OnBehalfAmountRequest(1, 10_000L),
                        new OnBehalfAmountRequest(1, 20_000L)))));
        assertThrows(EntityNotFoundException.class, () -> f.service.createDraft(
                onBehalfRequest(List.of(new OnBehalfAmountRequest(999, 10_000L)))));
    }

    private CreateFeeBatchRequest onBehalfRequest(List<OnBehalfAmountRequest> amounts) {
        return new CreateFeeBatchRequest("Thu hộ", null, YearMonth.of(2026, 5), null,
                List.of(new FeeBatchTypeRequest(12, null, null, null, amounts)));
    }

    @Test
    void draftMayBeIncompleteButIssueRequiresConfigurationAndNonPastDueDate() {
        Fixture f = new Fixture();

        var missingPrice = f.service.createDraft(new CreateFeeBatchRequest("Thiếu giá", null,
                YearMonth.of(2026, 5), f.dueDate,
                List.of(new FeeBatchTypeRequest(10, null, null, null, null))));
        assertThrows(InvalidRequestException.class, () -> f.service.issue(missingPrice.id()));

        var pastDue = f.service.createDraft(new CreateFeeBatchRequest("Quá hạn nộp", null,
                YearMonth.of(2026, 6), LocalDate.now().minusDays(1),
                List.of(new FeeBatchTypeRequest(10, 10_000L, null, null, null))));
        var blocked = assertThrows(InvalidRequestException.class, () -> f.service.issue(pastDue.id()));
        assertTrue(blocked.getMessage().contains("Due date"), blocked.getMessage());
    }

    @Test
    void stoppedFeeTypeBlocksNewBatchButSavedDraftCanStillBeUpdated() {
        Fixture f = new Fixture();
        var draft = f.service.createDraft(f.request(YearMonth.of(2026, 5)));

        f.areaFee.setActive(false);
        assertThrows(InvalidRequestException.class, () -> f.service.createDraft(f.request(YearMonth.of(2026, 6))));

        // Đợt nháp đã lưu trước khi ngừng vẫn sửa/phát hành được (BR-NV03-01).
        var updated = f.service.updateDraft(draft.id(), f.request(YearMonth.of(2026, 5)));
        assertEquals(draft.id(), updated.id());
        f.service.issue(draft.id());
        assertEquals(FeeBatchStatus.ISSUED, f.batches.get(0).getStatus());
    }

    @Test
    void sameFeeTypeCannotBeConfiguredTwiceInOneBatch() {
        Fixture f = new Fixture();
        assertThrows(InvalidRequestException.class, () -> f.service.createDraft(
                new CreateFeeBatchRequest("Trùng loại", null, YearMonth.of(2026, 5), null, List.of(
                        new FeeBatchTypeRequest(10, 10_000L, null, null, null),
                        new FeeBatchTypeRequest(10, 20_000L, null, null, null)))));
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
        // UC031: ngừng áp dụng rồi vẫn sửa được tên/mô tả; ngừng lại lần nữa thì bị chặn.
        assertThrows(InvalidRequestException.class, () -> service.stopApplying(1));
        when(repo.findByNameIgnoreCase("Trees 2")).thenReturn(Optional.empty());
        var updated = service.update(1,
                new com.bluemoon.apartment.api.request.DonationTypeRequest("Trees 2", "x"));
        assertEquals("Trees 2", updated.name());
        assertFalse(updated.active());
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
