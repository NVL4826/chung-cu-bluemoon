package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.response.Nv07Stats;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.common.validation.TextSearch;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.FeeBatch;
import com.bluemoon.apartment.domain.entity.FeeCollection;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.Vehicle;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.FeeBatchRepository;
import com.bluemoon.apartment.domain.repository.FeeCollectionRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.repository.VehicleRepository;
import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;
import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleStatus;
import com.bluemoon.apartment.domain.vocabulary.VehicleType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

/**
 * Truy vấn và thống kê NV07 (UC057-UC062): thuần đọc dữ liệu NV03/NV04/NV05 tại thời điểm xem,
 * chỉ tính Khoản thu chưa bị vô hiệu; "đã nộp" theo isPaid hiệu lực (huỷ ghi nhận mở lại khoản);
 * mọi kết quả hiển thị thời điểm xem tới phút. UC062 ghi nhật ký lập riêng.
 */
@Service
@Transactional(readOnly = true)
public class StatisticsService {
    private static final DateTimeFormatter VIEWED_AT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final FeeBatchRepository batches;
    private final FeeCollectionRepository collections;
    private final DonationCampaignRepository campaigns;
    private final DonationRepository donations;
    private final com.bluemoon.apartment.domain.repository.PaymentRecordRepository payments;
    private final VehicleRepository vehicles;
    private final HistoryRecordService history;
    private final ResidentRepository residents;
    private final PopulationChangeRepository populationChanges;

    public StatisticsService(FeeBatchRepository batches, FeeCollectionRepository collections,
                             DonationCampaignRepository campaigns, DonationRepository donations,
                             VehicleRepository vehicles, HistoryRecordService history) {
        this(batches, collections, campaigns, donations, vehicles, history, null, null, null);
    }

    public StatisticsService(FeeBatchRepository batches, FeeCollectionRepository collections,
                             DonationCampaignRepository campaigns, DonationRepository donations,
                             VehicleRepository vehicles, HistoryRecordService history,
                             ResidentRepository residents, PopulationChangeRepository populationChanges) {
        this(batches, collections, campaigns, donations, vehicles, history, residents,
                populationChanges, null);
    }

    @Autowired
    public StatisticsService(FeeBatchRepository batches, FeeCollectionRepository collections,
                             DonationCampaignRepository campaigns, DonationRepository donations,
                             VehicleRepository vehicles, HistoryRecordService history,
                             ResidentRepository residents, PopulationChangeRepository populationChanges,
                             com.bluemoon.apartment.domain.repository.PaymentRecordRepository payments) {
        this.batches = batches;
        this.collections = collections;
        this.campaigns = campaigns;
        this.donations = donations;
        this.vehicles = vehicles;
        this.history = history;
        this.residents = residents;
        this.populationChanges = populationChanges;
        this.payments = payments;
    }

    /** UC057: tổng hợp theo hộ trong đợt, lọc tùy chọn hộ/loại/tình trạng; chi tiết khoản của hộ chọn. */
    public Nv07Stats.HouseholdQueryView householdQuery(Integer batchId, Integer householdId,
                                                       Integer feeTypeId, String statusFilter) {
        return householdQuery(batchId, householdId, feeTypeId, statusFilter, null, null);
    }

    /**
     * UC057: thêm lọc hộ theo số căn/chủ hộ trong ảnh chụp của đợt; mã tình trạng không hợp lệ bị
     * từ chối thay vì trả danh sách rỗng lặng lẽ. Ở chi tiết, khoản đã vô hiệu vẫn hiển thị kèm nhãn
     * đã bị thay thế nhưng không tính vào tổng của hộ.
     */
    public Nv07Stats.HouseholdQueryView householdQuery(Integer batchId, Integer householdId,
                                                       Integer feeTypeId, String statusFilter,
                                                       String apartmentNumber, String headName) {
        if (statusFilter != null && !statusFilter.isBlank()
                && !List.of("NOT_PAID", "PAID", "PARTIALLY_PAID").contains(statusFilter.trim().toUpperCase(java.util.Locale.ROOT))) {
            throw new InvalidRequestException("Payment status must be NOT_PAID, PAID or PARTIALLY_PAID");
        }
        FeeBatch batch = requireBatch(batchId);
        List<FeeCollection> active = activeCollections(batchId);
        Totals batchTotals = totals(active);
        String apartmentFilter = TextSearch.trimToNull(apartmentNumber);
        List<Group> groups = groupByHousehold(active).stream()
                .filter(g -> householdId == null || g.householdId.equals(householdId))
                .filter(g -> apartmentFilter == null || apartmentFilter.equalsIgnoreCase(
                        g.apartmentNumber == null ? "" : g.apartmentNumber.trim()))
                .filter(g -> TextSearch.containsNormalized(g.headName, headName))
                .filter(g -> feeTypeId == null || g.items.stream()
                        .anyMatch(c -> feeTypeId.equals(c.getFeeType().getId())))
                .map(g -> g.limitedTo(feeTypeId))
                .filter(g -> !g.items.isEmpty())
                .filter(g -> statusFilter == null || statusFilter.isBlank()
                        || g.status().equalsIgnoreCase(statusFilter))
                .sorted(Comparator.comparing((Group g) -> g.apartmentNumber, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        List<Nv07Stats.HouseholdRow> rows = groups.stream().map(Group::toRow).toList();
        Totals listed = totals(groups.stream().flatMap(g -> g.items.stream()).toList());
        Nv07Stats.HouseholdDetail detail = householdId == null ? null : groups.stream()
                .filter(g -> g.householdId.equals(householdId))
                .findFirst().map(g -> {
                    List<FeeCollection> voided = collections.findAllByFeeBatchId(batchId).stream()
                            .filter(c -> householdId.equals(c.getHousehold().getId())
                                    && Boolean.TRUE.equals(c.getVoided())
                                    && (feeTypeId == null || feeTypeId.equals(c.getFeeType().getId())))
                            .toList();
                    return g.toDetail(batch, voided);
                }).orElse(null);
        return new Nv07Stats.HouseholdQueryView(now(), batch.getId(), batch.getName(),
                batchTotals.required, batchTotals.paid, batchTotals.outstanding,
                listed.required, listed.paid, listed.outstanding, rows, detail);
    }

    /** UC058: tổng phải thu/đã thu/còn nợ và hai cột số hộ theo từng loại khoản thu của đợt. */
    public Nv07Stats.TypeSummaryView typeSummary(Integer batchId) {
        FeeBatch batch = requireBatch(batchId);
        List<FeeCollection> active = activeCollections(batchId);
        Map<Integer, List<FeeCollection>> byType = new LinkedHashMap<>();
        for (FeeCollection c : active) {
            byType.computeIfAbsent(c.getFeeType().getId(), k -> new ArrayList<>()).add(c);
        }
        List<Nv07Stats.TypeRow> rows = byType.values().stream()
                .map(items -> {
                    Totals t = totals(items);
                    long households = items.stream().map(c -> c.getHousehold().getId()).distinct().count();
                    long paidHouseholds = items.stream().filter(this::isPaid)
                            .map(c -> c.getHousehold().getId()).distinct().count();
                    FeeCollection first = items.get(0);
                    return new Nv07Stats.TypeRow(first.getFeeType().getId(), first.getFeeType().getName(),
                            t.required, t.paid, t.outstanding, households, paidHouseholds);
                })
                .sorted(Comparator.comparing(Nv07Stats.TypeRow::feeTypeName))
                .toList();
        Totals all = totals(active);
        return new Nv07Stats.TypeSummaryView(now(), batch.getId(), batch.getName(), rows,
                all.required, all.paid, all.outstanding);
    }

    /** UC059: đếm hộ đã nộp hết/chưa nộp hết, tách quá hạn theo ngày chốt (mặc định hôm nay). */
    public Nv07Stats.HouseholdCountView householdCounts(Integer batchId, LocalDate cutoff) {
        FeeBatch batch = requireBatch(batchId);
        LocalDate effectiveCutoff = cutoff == null ? LocalDate.now() : cutoff;
        List<Group> groups = groupByHousehold(activeCollections(batchId));
        // UC059: "đã nộp hết" = mọi Khoản thu (chưa bị vô hiệu) đều đã nộp, diễn đạt thẳng theo isPaid.
        long paidAll = groups.stream().filter(g -> g.items.stream().allMatch(this::isPaid)).count();
        boolean overdue = isOverdue(batch, effectiveCutoff);
        long unpaid = groups.stream().filter(g -> g.items.stream().anyMatch(c -> !isPaid(c))).count();
        long unpaidOverdue = overdue ? unpaid : 0;
        long unpaidNotOverdue = overdue ? 0 : unpaid;
        return new Nv07Stats.HouseholdCountView(now(), batch.getId(), batch.getName(), effectiveCutoff,
                groups.size(), paidAll, unpaid, unpaidOverdue, unpaidNotOverdue);
    }

    /**
     * UC060: mục tiêu/tỉ lệ đạt (nửa lên một chữ số thập phân, mục tiêu trống hoặc 0 là "—",
     * vượt mục tiêu giữ nguyên >100%), số hộ đã đóng góp và đã đăng ký chưa nộp; đào xuống danh sách
     * Khoản đóng góp đã nộp (chỉ đợt đã mở/đã đóng; đợt soạn/huỷ soạn coi như chưa có kết quả).
     */
    /**
     * UC060 bước 2: danh sách Đợt đóng góp để chọn thống kê, lọc tùy chọn theo Loại đóng góp/khoảng
     * thời gian bắt đầu (kiểm đến >= từ); gồm cả đợt soạn/mở/đã đóng/đã huỷ soạn, đợt mở quá thời
     * gian kết thúc hiển thị "đã đóng (hết thời gian)" như UC036.
     */
    @Transactional(readOnly = true)
    public List<Nv07Stats.DonationCampaignOption> donationCampaignOptions(
            Integer donationTypeId, LocalDate startFrom, LocalDate startTo) {
        if (startFrom != null && startTo != null && startTo.isBefore(startFrom)) {
            throw new InvalidRequestException("Start date to must not be before start date from");
        }
        LocalDate today = LocalDate.now();
        return campaigns.findAll().stream()
                .filter(c -> donationTypeId == null || (c.getDonationType() != null
                        && donationTypeId.equals(c.getDonationType().getId())))
                .filter(c -> startFrom == null || (c.getStartDate() != null && !c.getStartDate().isBefore(startFrom)))
                .filter(c -> startTo == null || (c.getStartDate() != null && !c.getStartDate().isAfter(startTo)))
                .sorted(Comparator.comparing(com.bluemoon.apartment.domain.entity.DonationCampaign::getStartDate,
                                Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(com.bluemoon.apartment.domain.entity.DonationCampaign::getCreatedAt,
                                Comparator.nullsLast(Comparator.reverseOrder())))
                .map(c -> {
                    boolean closedByTime = c.getStatus() == DonationCampaignStatus.OPEN
                            && c.getEndDate() != null && c.getEndDate().isBefore(today);
                    String displayStatus = closedByTime || c.getStatus() == DonationCampaignStatus.CLOSED
                            ? "CLOSED" : c.getStatus() == null ? null : c.getStatus().name();
                    return new Nv07Stats.DonationCampaignOption(c.getId(), c.getName(),
                            c.getDonationType() == null ? null : c.getDonationType().getName(),
                            c.getStartDate(), c.getEndDate(), displayStatus, closedByTime);
                })
                .toList();
    }

    public Nv07Stats.DonationStatsView donationStats(Integer campaignId, boolean includeLines) {
        DonationCampaign campaign = campaigns.findById(campaignId)
                .orElseThrow(() -> new EntityNotFoundException("Donation campaign not found with id: " + campaignId));
        boolean open = campaign.getStatus() == DonationCampaignStatus.OPEN
                || campaign.getStatus() == DonationCampaignStatus.CLOSED;
        List<Donation> all = open ? donations.findAllByDonationCampaignId(campaignId) : List.of();
        List<Donation> paid = all.stream()
                .filter(d -> d.getRegistrationStatus() == DonationRegistrationStatus.PAID).toList();
        long paidTotal = paid.stream().mapToLong(d -> Math.round(d.getAmount())).sum();
        long paidHouseholds = paid.stream().map(d -> d.getHousehold().getId()).distinct().count();
        long registeredUnpaid = all.stream()
                .filter(d -> d.getRegistrationStatus() == DonationRegistrationStatus.REGISTERED)
                .map(d -> d.getHousehold().getId()).distinct().count();
        String achievement = achievement(paidTotal, campaign.getTargetAmount());
        // UC060/C3: thời điểm ghi nhận đã nộp là recordedAt của PaymentRecord hiệu lực gần nhất
        // (tiền mặt UC044 và QR đều tạo bản ghi); sắp giảm dần theo thời điểm ghi nhận thực tế.
        java.util.function.Function<Donation, java.time.LocalDateTime> recordedAtOf = d -> {
            if (payments == null) {
                return null;
            }
            return payments.findAllByDonationId(d.getId()).stream()
                    .filter(p -> p.getStatus() == com.bluemoon.apartment.domain.vocabulary.PaymentStatus.EFFECTIVE)
                    .map(com.bluemoon.apartment.domain.entity.PaymentRecord::getRecordedAt)
                    .filter(java.util.Objects::nonNull)
                    .max(java.time.LocalDateTime::compareTo)
                    .orElse(null);
        };
        List<Nv07Stats.DonationLine> lines = includeLines
                ? paid.stream()
                        .sorted(Comparator.comparing(recordedAtOf,
                                        Comparator.nullsLast(Comparator.reverseOrder()))
                                .thenComparing(Donation::getDonationDate,
                                        Comparator.nullsLast(Comparator.reverseOrder()))
                                .thenComparing(d -> d.getHousehold().getApartmentNumber(),
                                        Comparator.nullsLast(String::compareTo)))
                        .map(d -> new Nv07Stats.DonationLine(d.getId(), d.getHousehold().getId(),
                                d.getHousehold().getApartmentNumber(), d.getHousehold().getOwnerName(),
                                Math.round(d.getAmount()), d.getDonationDate(), recordedAtOf.apply(d)))
                        .toList()
                : List.of();
        return new Nv07Stats.DonationStatsView(now(), campaign.getId(), campaign.getName(),
                campaign.getStatus() == null ? null : campaign.getStatus().name(),
                campaign.getDonationType() == null ? null : campaign.getDonationType().getName(),
                campaign.getStartDate(), campaign.getEndDate(), campaign.getTargetAmount(),
                paidTotal, paidHouseholds, registeredUnpaid, achievement, lines);
    }

    /** UC061: chỉ xe đang gửi của hộ đang sinh sống tại thời điểm xem; nhóm theo loại xe đã lưu. */
    public Nv07Stats.ParkingStatsView parkingStats() {
        List<Vehicle> sending = sendingOfResidingHouseholds(null);
        Map<String, Long> counts = new LinkedHashMap<>();
        for (Vehicle v : sending) {
            counts.merge(v.getType().name(), 1L, Long::sum);
        }
        List<Nv07Stats.TypeCount> byType = counts.entrySet().stream()
                .map(e -> new Nv07Stats.TypeCount(e.getKey(), e.getValue()))
                .sorted(Comparator.comparing(Nv07Stats.TypeCount::type))
                .toList();
        long households = sending.stream().map(v -> v.getHousehold().getId()).distinct().count();
        String message = sending.isEmpty() ? "No sending vehicles from residing households" : null;
        return new Nv07Stats.ParkingStatsView(now(), sending.size(), byType, households, message);
    }

    /**
     * UC061 đào xuống: danh sách hộ đang sinh sống có xe đang gửi, kèm số xe từng loại (hoặc tổng khi
     * đào theo một loại); sắp theo số căn tăng dần. "Đang sinh sống" = hộ chưa kết thúc và còn cư dân
     * đang cư trú thuộc hộ tại thời điểm xem (không chỉ dựa vào trạng thái hộ lưu).
     */
    public Nv07Stats.ParkingHouseholdsView parkingHouseholds(String vehicleType) {
        VehicleType typeFilter = null;
        String label = "ALL";
        if (vehicleType != null && !vehicleType.isBlank()) {
            try {
                typeFilter = VehicleType.valueOf(vehicleType.trim().toUpperCase(java.util.Locale.ROOT));
                label = typeFilter.name();
            } catch (IllegalArgumentException e) {
                throw new InvalidRequestException("Vehicle type must be MOTORBIKE or CAR");
            }
        }
        Map<Integer, List<Vehicle>> byHousehold = new LinkedHashMap<>();
        for (Vehicle v : sendingOfResidingHouseholds(typeFilter)) {
            byHousehold.computeIfAbsent(v.getHousehold().getId(), k -> new ArrayList<>()).add(v);
        }
        List<Nv07Stats.ParkingHouseholdRow> rows = byHousehold.values().stream()
                .map(items -> {
                    Household household = items.get(0).getHousehold();
                    long motorbike = items.stream().filter(v -> v.getType() == VehicleType.MOTORBIKE).count();
                    long car = items.stream().filter(v -> v.getType() == VehicleType.CAR).count();
                    return new Nv07Stats.ParkingHouseholdRow(household.getId(),
                            household.getApartmentNumber(), headNameOf(household), motorbike, car, items.size());
                })
                .sorted(Comparator.comparing(Nv07Stats.ParkingHouseholdRow::apartmentNumber,
                        Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)))
                .toList();
        String message = rows.isEmpty() ? "No sending vehicles from residing households" : null;
        return new Nv07Stats.ParkingHouseholdsView(now(), label, message, rows);
    }

    private List<Vehicle> sendingOfResidingHouseholds(VehicleType typeFilter) {
        Set<Integer> residingIds = residingHouseholdIds();
        return vehicles.findAll().stream()
                .filter(v -> v.getStatus() == VehicleStatus.SENDING
                        || (v.getStatus() == null && Boolean.TRUE.equals(v.getIsActive())))
                .filter(v -> typeFilter == null || v.getType() == typeFilter)
                .filter(v -> v.getHousehold() != null
                        && v.getHousehold().getStatus() != HouseholdStatus.ENDED
                        && (residingIds == null || residingIds.contains(v.getHousehold().getId())))
                .toList();
    }

    /** Hộ còn ít nhất một cư dân đang cư trú tại thời điểm xem; null khi không có dữ liệu cư dân (dự phòng cũ). */
    private Set<Integer> residingHouseholdIds() {
        if (residents == null || populationChanges == null) {
            return null;
        }
        Set<Integer> ids = new HashSet<>();
        List<com.bluemoon.apartment.domain.entity.Resident> all = residents.findAll();
        if (all == null) {
            return ids;
        }
        for (var resident : all) {
            if (resident.getHousehold() == null || resident.getId() == null) {
                continue;
            }
            List<com.bluemoon.apartment.domain.entity.PopulationChange> changes =
                    populationChanges.findAllByResidentIdOrderByStartDateAscCreatedAtAsc(resident.getId());
            List<com.bluemoon.apartment.domain.entity.PopulationChange> safe =
                    changes == null ? List.of() : changes;
            if (ResidencyService.derive(safe, LocalDate.now()).isResiding()) {
                ids.add(resident.getHousehold().getId());
            }
        }
        return ids;
    }

    private String headNameOf(Household household) {
        if (residents != null && household.getId() != null) {
            List<com.bluemoon.apartment.domain.entity.Resident> members = residents.findAllByHouseholdId(household.getId());
            if (members != null) {
                String head = members.stream()
                        .filter(r -> Boolean.TRUE.equals(r.getIsOwner()))
                        .map(com.bluemoon.apartment.domain.entity.Resident::getFullName)
                        .findFirst().orElse(null);
                if (head != null) {
                    return head;
                }
            }
        }
        return household.getOwnerName();
    }

    /**
     * UC062: danh sách hộ còn nợ (hoặc chỉ quá hạn), chi tiết từng khoản còn nợ chưa bị vô hiệu,
     * sắp hộ theo số căn và khoản theo tên loại; ghi nhật ký lập cùng lúc hiển thị thành công.
     */
    public Nv07Stats.OverdueView overdueList(Integer batchId, LocalDate cutoff, boolean overdueOnly,
                                             Integer householdId, Integer feeTypeId) {
        return overdueList(batchId, cutoff, overdueOnly, householdId, feeTypeId, null);
    }

    /** C2 (UC062): lập danh sách trên đúng phiên bản đợt thu người dùng đang xem; lệch phiên bản phải tải lại. */
    public Nv07Stats.OverdueView overdueList(Integer batchId, LocalDate cutoff, boolean overdueOnly,
                                             Integer householdId, Integer feeTypeId, Integer expectedVersion) {
        FeeBatch batch = requireBatch(batchId);
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(
                expectedVersion, batch.getVersion(), "Fee batch");
        // UC062 luồng 3a: phạm vi quá hạn bắt buộc có ngày chốt, không âm thầm lấy hôm nay.
        if (overdueOnly && cutoff == null) {
            throw new InvalidRequestException("Cutoff date is required for the overdue scope");
        }
        LocalDate effectiveCutoff = cutoff == null ? LocalDate.now() : cutoff;
        if (overdueOnly && !isOverdue(batch, effectiveCutoff)) {
            String emptyScope = "batch=" + batchId + ";cutoff=" + effectiveCutoff
                    + ";overdueOnly=true;household=" + householdId + ";feeType=" + feeTypeId
                    + ";total=0;households=0";
            history.recordAction("OverdueList", batchId, "GENERATE",
                    "scope: " + emptyScope + "; result: empty (batch not overdue)");
            return new Nv07Stats.OverdueView(now(), batch.getId(), batch.getName(), effectiveCutoff,
                    true, householdId, feeTypeId, 0, 0, List.of());
        }
        List<Nv07Stats.OverdueHousehold> households = groupByHousehold(activeCollections(batchId)).stream()
                .filter(g -> householdId == null || g.householdId.equals(householdId))
                .map(g -> g.limitedTo(feeTypeId))
                .filter(g -> g.outstanding() > 0)
                .sorted(Comparator.comparing((Group g) -> g.apartmentNumber, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(g -> new Nv07Stats.OverdueHousehold(g.householdId, g.apartmentNumber, g.headName,
                        g.outstanding(), g.items.stream().filter(c -> !isPaid(c))
                                .sorted(Comparator.comparing(c -> c.getFeeType().getName()))
                                .map(c -> item(c, batch)).toList()))
                .toList();
        long total = households.stream().mapToLong(Nv07Stats.OverdueHousehold::outstandingVnd).sum();
        String scope = "batch=" + batchId + ";cutoff=" + effectiveCutoff
                + ";overdueOnly=" + overdueOnly + ";household=" + householdId
                + ";feeType=" + feeTypeId + ";total=" + total + ";households=" + households.size();
        history.recordAction("OverdueList", batchId, "GENERATE",
                "scope: " + scope + "; result: " + households.size() + " households");
        return new Nv07Stats.OverdueView(now(), batch.getId(), batch.getName(), effectiveCutoff,
                overdueOnly, householdId, feeTypeId, total, households.size(), households);
    }

    // ---------- helpers ----------

    private FeeBatch requireBatch(Integer id) {
        FeeBatch batch = batches.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Fee batch not found with id: " + id));
        if (batch.getStatus() == com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus.DRAFT
                || batch.getStatus() == com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus.DRAFT_CANCELLED) {
            throw new InvalidRequestException("Fee batch has not been issued");
        }
        return batch;
    }

    private List<FeeCollection> activeCollections(Integer batchId) {
        return collections.findAllByFeeBatchId(batchId).stream()
                .filter(c -> !Boolean.TRUE.equals(c.getVoided()))
                .toList();
    }

    private List<Group> groupByHousehold(List<FeeCollection> active) {
        Map<Integer, List<FeeCollection>> byHousehold = new LinkedHashMap<>();
        for (FeeCollection c : active) {
            byHousehold.computeIfAbsent(c.getHousehold().getId(), k -> new ArrayList<>()).add(c);
        }
        return byHousehold.values().stream().map(Group::new).toList();
    }

    private record Totals(long required, long paid, long outstanding) {
    }

    private Totals totals(List<FeeCollection> items) {
        long required = items.stream().mapToLong(c -> Math.round(c.getAmount())).sum();
        long paid = items.stream().filter(this::isPaid).mapToLong(c -> Math.round(c.getAmount())).sum();
        return new Totals(required, paid, required - paid);
    }

    private boolean isPaid(FeeCollection c) {
        return Boolean.TRUE.equals(c.getIsPaid());
    }

    private boolean isOverdue(FeeBatch batch, LocalDate cutoff) {
        return batch.getDueDate() != null && batch.getDueDate().isBefore(cutoff);
    }

    private Nv07Stats.ItemRow item(FeeCollection c, FeeBatch batch) {
        long amount = Math.round(c.getAmount());
        long paid = isPaid(c) ? amount : 0;
        boolean voided = Boolean.TRUE.equals(c.getVoided());
        return new Nv07Stats.ItemRow(c.getFeeType().getId(), c.getFeeType().getName(), amount, paid,
                amount - paid, c.getDueDate() != null ? c.getDueDate() : batch.getDueDate(),
                voided, voided);
    }

    private String now() {
        return LocalDateTime.now().format(VIEWED_AT);
    }

    /** Tỉ lệ đạt mục tiêu: trống/0 là "—"; nửa lên một chữ số thập phân; vượt 100% giữ nguyên. */
    static String achievement(long donated, Double target) {
        if (target == null || target <= 0) {
            return "—";
        }
        BigDecimal percent = BigDecimal.valueOf(donated)
                .multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(target), 1, RoundingMode.HALF_UP);
        return percent.toPlainString().replace('.', ',') + "%";
    }

    private final class Group {
        final Integer householdId;
        final String apartmentNumber;
        final String headName;
        List<FeeCollection> items;

        Group(List<FeeCollection> items) {
            this.items = items;
            FeeCollection first = items.get(0);
            this.householdId = first.getHousehold().getId();
            this.apartmentNumber = first.getSnapshotApartmentNumber() != null
                    ? first.getSnapshotApartmentNumber() : first.getHousehold().getApartmentNumber();
            this.headName = first.getSnapshotHeadName() != null
                    ? first.getSnapshotHeadName() : first.getHousehold().getOwnerName();
            // Giữ thứ tự ổn định để kết quả lặp lại được
            this.items = new ArrayList<>(items);
            this.items.sort(Comparator.comparing(c -> c.getFeeType().getName()));
        }

        private Group(Integer householdId, String apartmentNumber, String headName,
                      List<FeeCollection> items) {
            this.householdId = householdId;
            this.apartmentNumber = apartmentNumber;
            this.headName = headName;
            this.items = new ArrayList<>(items);
        }

        Group limitedTo(Integer feeTypeId) {
            if (feeTypeId == null) {
                return this;
            }
            List<FeeCollection> filtered = items.stream()
                    .filter(c -> feeTypeId.equals(c.getFeeType().getId())).toList();
            if (filtered.isEmpty()) {
                return new Group(householdId, apartmentNumber, headName, List.of());
            }
            return new Group(filtered);
        }

        long required() {
            return items.stream().mapToLong(c -> Math.round(c.getAmount())).sum();
        }

        long paid() {
            return items.stream().filter(c -> isPaid(c)).mapToLong(c -> Math.round(c.getAmount())).sum();
        }

        long outstanding() {
            return required() - paid();
        }

        String status() {
            long paidCount = items.stream().filter(c -> isPaid(c)).count();
            if (paidCount == 0) {
                return "NOT_PAID";
            }
            return paidCount == items.size() ? "PAID" : "PARTIALLY_PAID";
        }

        Nv07Stats.HouseholdRow toRow() {
            return new Nv07Stats.HouseholdRow(householdId, apartmentNumber, headName,
                    required(), paid(), outstanding(), status());
        }

        Nv07Stats.HouseholdDetail toDetail(FeeBatch batch) {
            return toDetail(batch, List.of());
        }

        /** Khoản vô hiệu hiển thị kèm nhãn đã bị thay thế ở cuối cùng tên loại, không tính tổng hộ. */
        Nv07Stats.HouseholdDetail toDetail(FeeBatch batch, List<FeeCollection> voidedItems) {
            List<Nv07Stats.ItemRow> rows = new ArrayList<>();
            items.stream().sorted(Comparator.comparing(c -> c.getFeeType().getName()))
                    .map(c -> item(c, batch)).forEach(rows::add);
            voidedItems.stream().sorted(Comparator.comparing(c -> c.getFeeType().getName()))
                    .map(c -> item(c, batch)).forEach(rows::add);
            return new Nv07Stats.HouseholdDetail(householdId, apartmentNumber, headName,
                    required(), paid(), outstanding(), status(), rows);
        }
    }
}
