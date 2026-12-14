package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.response.Nv01Stats;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Apartment;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.entity.Resident;
import com.bluemoon.apartment.domain.repository.ApartmentRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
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
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/**
 * Thống kê NV01 thuần đọc tại thời điểm thống kê (chỉ Ban quản trị): UC004 đếm Cư dân theo
 * một tiêu chí (độ tuổi/giới tính/trạng thái cư trú) trong phạm vi trạng thái đã chọn, UC014
 * đếm Căn hộ theo một tiêu chí (trạng thái/tầng/loại/diện tích) trên toàn bộ danh mục. Không
 * sửa dữ liệu, không lưu báo cáo, không kết xuất (thuộc UC015) và không ghi vết lần thống kê.
 */
@Service
@Transactional(readOnly = true)
public class Nv01StatisticsService {
    private static final DateTimeFormatter VIEWED_AT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private static final List<String> AGE_VALUES = List.of("AGE_0_5", "AGE_6_17", "AGE_18_59", "AGE_60_PLUS");
    private static final List<String> RESIDING_VALUES = List.of(
            "PERMANENT", "TEMPORARY_RESIDENCE", "TEMPORARY_ABSENCE");
    private static final List<String> ENDED_VALUES = List.of("MOVED_OUT", "DECEASED");
    private static final Set<String> RESIDING = Set.copyOf(RESIDING_VALUES);
    private static final Set<String> ENDED = Set.copyOf(ENDED_VALUES);
    private static final List<String> AREA_VALUES = List.of(
            "UNDER_50", "FROM_50_TO_UNDER_100", "FROM_100_TO_UNDER_150", "FROM_150");

    private final ResidentRepository residents;
    private final PopulationChangeRepository populationChanges;
    private final ApartmentRepository apartments;
    private final HouseholdRepository households;

    public Nv01StatisticsService(ResidentRepository residents, PopulationChangeRepository populationChanges,
                                 ApartmentRepository apartments, HouseholdRepository households) {
        this.residents = residents;
        this.populationChanges = populationChanges;
        this.apartments = apartments;
        this.households = households;
    }

    /**
     * UC004: đếm cư dân trong phạm vi trạng thái đã chọn theo tiêu chí (mặc định độ tuổi +
     * đang cư trú). Độ tuổi chỉ hợp lệ với phạm vi đang cư trú (luồng 4a); mọi giá trị của
     * tiêu chí trong phạm vi đều có dòng kể cả bằng 0, phạm vi trống vẫn trả bảng toàn 0 (6a).
     */
    public Nv01Stats.ResidentStatsView residentStats(String criterionParam, String scopeParam) {
        String criterion = normalize(criterionParam, "AGE");
        String scope = normalize(scopeParam, "RESIDING");
        if (!Set.of("AGE", "GENDER", "RESIDENCY_STATUS").contains(criterion)) {
            throw new InvalidRequestException("Unknown resident statistics criterion: " + criterionParam);
        }
        if (!Set.of("RESIDING", "ENDED", "ALL").contains(scope)) {
            throw new InvalidRequestException("Unknown resident scope: " + scopeParam);
        }
        if ("AGE".equals(criterion) && !"RESIDING".equals(scope)) {
            throw new InvalidRequestException("Age criterion only applies to the residing scope");
        }

        List<String> values = valuesFor(criterion, scope);
        Map<String, Long> counts = new LinkedHashMap<>();
        values.forEach(v -> counts.put(v, 0L));

        LocalDate today = LocalDate.now();
        Map<Integer, List<PopulationChange>> changesByResident = new LinkedHashMap<>();
        for (PopulationChange change : populationChanges.findAll()) {
            if (change.getResident() != null && change.getResident().getId() != null) {
                changesByResident.computeIfAbsent(change.getResident().getId(), k -> new ArrayList<>()).add(change);
            }
        }
        long total = 0;
        for (Resident resident : residents.findAll()) {
            String status = deriveStatus(changesByResident.getOrDefault(resident.getId(), List.of()), today);
            boolean inScope = "ALL".equals(scope)
                    || ("RESIDING".equals(scope) && RESIDING.contains(status))
                    || ("ENDED".equals(scope) && ENDED.contains(status));
            if (!inScope) {
                continue;
            }
            total++;
            counts.merge(valueOf(resident, criterion, status, today), 1L, Long::sum);
        }
        return new Nv01Stats.ResidentStatsView(criterion, scope, now(), total, rows(values, counts, total));
    }

    /**
     * UC014: đếm căn hộ trên toàn bộ danh mục theo tiêu chí đã chọn (mặc định trạng thái
     * trống/đang ở suy từ hộ đang sinh sống). Tập giá trị cố định (trạng thái, diện tích)
     * luôn đủ dòng; tầng/loại chỉ gồm giá trị đang có căn hộ. Danh mục trống: empty, không dòng (5a).
     */
    public Nv01Stats.ApartmentStatsView apartmentStats(String criterionParam) {
        String criterion = normalize(criterionParam, "STATUS");
        if (!Set.of("STATUS", "FLOOR", "TYPE", "AREA").contains(criterion)) {
            throw new InvalidRequestException("Unknown apartment statistics criterion: " + criterionParam);
        }
        List<Apartment> all = apartments.findAll();
        long total = all.size();
        if (total == 0) {
            return new Nv01Stats.ApartmentStatsView(criterion, now(), 0, true, List.of());
        }

        Map<String, Long> counts = new LinkedHashMap<>();
        switch (criterion) {
            case "STATUS" -> {
                counts.put("EMPTY", 0L);
                counts.put("OCCUPIED", 0L);
                Set<Integer> occupiedIds = new java.util.HashSet<>();
                for (Household household : households.findAll()) {
                    if (household.getApartment() != null
                            && (household.getStatus() == null || household.getStatus() == HouseholdStatus.ACTIVE)) {
                        occupiedIds.add(household.getApartment().getId());
                    }
                }
                for (Apartment apartment : all) {
                    counts.merge(occupiedIds.contains(apartment.getId()) ? "OCCUPIED" : "EMPTY", 1L, Long::sum);
                }
            }
            case "FLOOR" -> {
                Map<Integer, Long> byFloor = new TreeMap<>();
                long noFloor = 0;
                for (Apartment apartment : all) {
                    if (apartment.getFloor() == null) {
                        noFloor++;
                    } else {
                        byFloor.merge(apartment.getFloor(), 1L, Long::sum);
                    }
                }
                byFloor.forEach((floor, count) -> counts.put(floor.toString(), count));
                if (noFloor > 0) {
                    counts.put("UNKNOWN", noFloor);
                }
            }
            case "TYPE" -> {
                Map<String, Long> byType = new TreeMap<>();
                for (Apartment apartment : all) {
                    String type = apartment.getType() == null || apartment.getType().isBlank()
                            ? "UNKNOWN" : apartment.getType().trim();
                    byType.merge(type, 1L, Long::sum);
                }
                byType.forEach(counts::put);
            }
            default -> { // AREA: bốn khoảng nửa mở cố định, luôn đủ dòng
                AREA_VALUES.forEach(v -> counts.put(v, 0L));
                for (Apartment apartment : all) {
                    counts.merge(areaValue(apartment.getAreaM2()), 1L, Long::sum);
                }
            }
        }
        return new Nv01Stats.ApartmentStatsView(criterion, now(), total, false,
                rows(new ArrayList<>(counts.keySet()), counts, total));
    }

    // ---------- UC004 helpers ----------

    private List<String> valuesFor(String criterion, String scope) {
        return switch (criterion) {
            case "AGE" -> AGE_VALUES;
            case "GENDER" -> List.of("MALE", "FEMALE", "OTHER");
            default -> "RESIDING".equals(scope) ? RESIDING_VALUES
                    : "ENDED".equals(scope) ? ENDED_VALUES
                    : List.of("PERMANENT", "TEMPORARY_RESIDENCE", "TEMPORARY_ABSENCE", "MOVED_OUT", "DECEASED");
        };
    }

    private String valueOf(Resident resident, String criterion, String status, LocalDate today) {
        return switch (criterion) {
            case "AGE" -> ageValue(today.getYear() - resident.getDateOfBirth().getYear());
            case "GENDER" -> resident.getGender() == null ? Gender.OTHER.name() : resident.getGender().name();
            default -> status;
        };
    }

    private String ageValue(int age) {
        if (age <= 5) {
            return "AGE_0_5";
        }
        if (age <= 17) {
            return "AGE_6_17";
        }
        if (age <= 59) {
            return "AGE_18_59";
        }
        return "AGE_60_PLUS";
    }

    /**
     * Trạng thái cư trú hiện hành gồm năm giá trị, suy từ biến động gần nhất còn hiệu lực
     * (BR-NV01-07) như {@link ResidencyService#derive}, tách nhóm đã kết thúc cư trú thành
     * đã chuyển đi (kể cả kết thúc đợt tạm trú mở từ ngoài hộ) và đã mất.
     */
    static String deriveStatus(List<PopulationChange> changes, LocalDate asOf) {
        List<PopulationChange> effective = changes.stream()
                .filter(c -> c.getChangeType() != null && c.getChangeType() != ChangeType.CHANGE_INFO)
                .filter(c -> c.getStartDate() != null && !c.getStartDate().isAfter(asOf))
                .sorted(Comparator.comparing(PopulationChange::getStartDate)
                        .thenComparing(c -> c.getCreatedAt() == null ? LocalDate.EPOCH.atStartOfDay() : c.getCreatedAt()))
                .toList();
        if (effective.isEmpty()) {
            return "PERMANENT";
        }
        PopulationChange last = effective.get(effective.size() - 1);
        return switch (last.getChangeType()) {
            case MOVE_IN, BIRTH -> "PERMANENT";
            case TEMPORARY_RESIDENCE -> last.getEndDate() != null && asOf.isAfter(last.getEndDate())
                    ? "MOVED_OUT" : "TEMPORARY_RESIDENCE";
            case TEMPORARY_ABSENCE -> last.getEndDate() != null && asOf.isAfter(last.getEndDate())
                    ? "PERMANENT" : "TEMPORARY_ABSENCE";
            case END_TEMPORARY_RESIDENCE -> Boolean.TRUE.equals(last.getFromOutsideHousehold())
                    ? "MOVED_OUT" : "PERMANENT";
            case END_TEMPORARY_ABSENCE -> "PERMANENT";
            case MOVE_OUT -> "MOVED_OUT";
            case DEATH -> "DECEASED";
            case CHANGE_INFO -> "PERMANENT";
        };
    }

    // ---------- UC014 helpers ----------

    private String areaValue(Double areaM2) {
        double area = areaM2 == null ? 0 : areaM2;
        if (area < 50) {
            return "UNDER_50";
        }
        if (area < 100) {
            return "FROM_50_TO_UNDER_100";
        }
        if (area < 150) {
            return "FROM_100_TO_UNDER_150";
        }
        return "FROM_150";
    }

    // ---------- chung ----------

    private List<Nv01Stats.Row> rows(List<String> values, Map<String, Long> counts, long total) {
        return values.stream()
                .map(v -> new Nv01Stats.Row(v, counts.getOrDefault(v, 0L), percentage(counts.getOrDefault(v, 0L), total)))
                .toList();
    }

    /** Tỷ lệ phần trăm một chữ số thập phân (nửa lên); tổng bằng 0 thì để trống (null). */
    private Double percentage(long count, long total) {
        if (total == 0) {
            return null;
        }
        return BigDecimal.valueOf(count)
                .multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(total), 1, RoundingMode.HALF_UP)
                .doubleValue();
    }

    private String normalize(String value, String defaultValue) {
        return value == null || value.isBlank() ? defaultValue : value.trim().toUpperCase(Locale.ROOT);
    }

    private String now() {
        return LocalDateTime.now().format(VIEWED_AT);
    }
}
