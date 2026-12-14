package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.domain.entity.PopulationChange;
import com.bluemoon.apartment.domain.repository.PopulationChangeRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.ChangeType;
import com.bluemoon.apartment.domain.vocabulary.ResidencyStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;

/**
 * Suy trạng thái cư trú từ biến động gần nhất còn hiệu lực (SRS NV01/BR-NV01-10),
 * thay cho field trạng thái lưu trực tiếp. Thuần logic suy diễn nằm ở {@link #derive}
 * để kiểm thử không cần Spring.
 */
@Service
@Transactional(readOnly = true)
public class ResidencyService {
    private final ResidentRepository residents;
    private final PopulationChangeRepository populationChanges;

    public ResidencyService(ResidentRepository residents, PopulationChangeRepository populationChanges) {
        this.residents = residents;
        this.populationChanges = populationChanges;
    }

    public ResidencyStatus statusOf(Integer residentId) {
        return statusOf(residentId, LocalDate.now());
    }

    public ResidencyStatus statusOf(Integer residentId, LocalDate asOf) {
        if (!residents.existsById(residentId)) {
            throw new EntityNotFoundException("Resident not found with id: " + residentId);
        }
        return derive(populationChanges.findAllByResidentIdOrderByStartDateAscCreatedAtAsc(residentId), asOf);
    }

    public boolean isResiding(Integer residentId) {
        return isResiding(residentId, LocalDate.now());
    }

    public boolean isResiding(Integer residentId, LocalDate asOf) {
        return statusOf(residentId, asOf).isResiding();
    }

    /**
     * Suy trạng thái tại {@code asOf} từ danh sách biến động (mọi thứ tự đầu vào).
     * Chưa có biến động hiệu lực nào: cư dân lập trực tiếp (dữ liệu cũ) coi như thường trú.
     * Tạm vắng hết hạn tự kết thúc về thường trú; tạm trú hết hạn coi như đã kết thúc cư trú
     * khi đợt mở từ ngoài hộ, ngược lại hệ thống ghi biến động kết thúc khi tới hạn.
     */
    public static ResidencyStatus derive(List<PopulationChange> changes, LocalDate asOf) {
        List<PopulationChange> effective = changes.stream()
                .filter(c -> c.getChangeType() != null && c.getChangeType() != ChangeType.CHANGE_INFO)
                .filter(c -> c.getStartDate() != null && !c.getStartDate().isAfter(asOf))
                .sorted(Comparator.comparing(PopulationChange::getStartDate)
                        .thenComparing(c -> c.getCreatedAt() == null ? LocalDate.EPOCH.atStartOfDay() : c.getCreatedAt()))
                .toList();
        if (effective.isEmpty()) {
            return ResidencyStatus.PERMANENT;
        }
        PopulationChange last = effective.get(effective.size() - 1);
        return switch (last.getChangeType()) {
            case MOVE_IN, BIRTH -> ResidencyStatus.PERMANENT;
            case TEMPORARY_RESIDENCE -> last.getEndDate() != null && asOf.isAfter(last.getEndDate())
                    ? ResidencyStatus.ENDED : ResidencyStatus.TEMPORARY_RESIDENCE;
            case TEMPORARY_ABSENCE -> last.getEndDate() != null && asOf.isAfter(last.getEndDate())
                    ? ResidencyStatus.PERMANENT : ResidencyStatus.TEMPORARY_ABSENCE;
            case END_TEMPORARY_RESIDENCE -> Boolean.TRUE.equals(last.getFromOutsideHousehold())
                    ? ResidencyStatus.ENDED : ResidencyStatus.PERMANENT;
            case END_TEMPORARY_ABSENCE -> ResidencyStatus.PERMANENT;
            case MOVE_OUT, DEATH -> ResidencyStatus.ENDED;
            case CHANGE_INFO -> ResidencyStatus.PERMANENT;
        };
    }
}
