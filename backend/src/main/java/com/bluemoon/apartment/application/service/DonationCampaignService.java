package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.DonationCampaignRequest;
import com.bluemoon.apartment.api.response.DonationCampaignResponse;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.validation.TextSearch;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.DonationTypeRepository;
import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;
import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

@Service
@Transactional
public class DonationCampaignService {
    private final DonationCampaignRepository campaigns;
    private final DonationRepository donations;
    private final DonationTypeRepository donationTypes;
    private final HistoryRecordService history;

    public DonationCampaignService(DonationCampaignRepository campaigns, DonationRepository donations,
                                   DonationTypeRepository donationTypes, HistoryRecordService history) {
        this.campaigns = campaigns;
        this.donations = donations;
        this.donationTypes = donationTypes;
        this.history = history;
    }

    public DonationCampaignResponse create(DonationCampaignRequest request) {
        requireValidRange(request);
        // UC037: Loại đóng góp bắt buộc; mục tiêu khi nhập phải nguyên dương; tên cắt khoảng trắng.
        if (request.donationTypeId() == null) {
            throw new InvalidRequestException("Donation type is required");
        }
        if (request.targetAmount() != null && request.targetAmount() <= 0) {
            throw new InvalidRequestException("Target amount must be positive");
        }
        // Kiểm lại điều kiện ngay trước lưu: Loại đóng góp có thể vừa bị ngừng áp dụng.
        resolveDonationType(request.donationTypeId());
        DonationCampaign saved = campaigns.save(DonationCampaign.builder()
                .name(request.name() == null ? null : request.name().trim())
                .description(request.description())
                .startDate(request.startDate())
                .endDate(request.endDate())
                .targetAmount(request.targetAmount())
                .donationType(resolveDonationType(request.donationTypeId()))
                .status(DonationCampaignStatus.DRAFT)
                .createdBy(CurrentUser.currentUsername())
                .build());
        history.recordAction("DonationCampaign", saved.getId(), "CREATE");
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public DonationCampaignResponse getById(Integer id) {
        return campaigns.findById(id)
                .map(this::toResponse)
                .orElseThrow(() -> new EntityNotFoundException("Donation campaign not found with id: " + id));
    }

    @Transactional(readOnly = true)
    public Page<DonationCampaignResponse> listAll(Pageable pageable) {
        return campaigns.findAll(pageable).map(this::toResponse);
    }

    /**
     * UC036: lọc theo tên chứa chuỗi, Loại đóng góp, trạng thái (kể cả đợt OPEN đã quá hạn kết thúc
     * được coi là đã đóng) và khoảng ngày bắt đầu; sắp ngày bắt đầu giảm dần rồi ngày tạo giảm dần;
     * phân trang 5/10/20. Khoảng ngày không hợp lệ (đến trước từ) bị từ chối, không truy vấn.
     */
    @Transactional(readOnly = true)
    public Page<DonationCampaignResponse> searchCampaigns(String name, Integer donationTypeId,
                                                          String status, LocalDate startFrom,
                                                          LocalDate startTo, Pageable pageable) {
        if (pageable.getPageSize() != 5 && pageable.getPageSize() != 10 && pageable.getPageSize() != 20) {
            throw new InvalidRequestException("Page size must be one of 5, 10, 20");
        }
        if (startFrom != null && startTo != null && startTo.isBefore(startFrom)) {
            throw new InvalidRequestException("Start date to must not be before start date from");
        }
        String statusFilter = status == null || status.isBlank() ? null : status.trim().toUpperCase(Locale.ROOT);
        if (statusFilter != null && !List.of("DRAFT", "OPEN", "CLOSED", "DRAFT_CANCELLED").contains(statusFilter)) {
            throw new InvalidRequestException("Campaign status must be DRAFT, OPEN, CLOSED or DRAFT_CANCELLED");
        }
        List<DonationCampaignResponse> filtered = campaigns.findAll().stream()
                .filter(c -> TextSearch.containsIgnoreCase(c.getName(), name))
                .filter(c -> donationTypeId == null || (c.getDonationType() != null
                        && donationTypeId.equals(c.getDonationType().getId())))
                .filter(c -> startFrom == null || (c.getStartDate() != null && !c.getStartDate().isBefore(startFrom)))
                .filter(c -> startTo == null || (c.getStartDate() != null && !c.getStartDate().isAfter(startTo)))
                .filter(c -> statusFilter == null || effectiveStatus(c).equals(statusFilter))
                .sorted(Comparator.comparing(DonationCampaign::getStartDate,
                                Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(DonationCampaign::getCreatedAt,
                                Comparator.nullsLast(Comparator.reverseOrder())))
                .map(this::toResponse)
                .toList();
        int from = Math.min((int) pageable.getOffset(), filtered.size());
        int to = Math.min(from + pageable.getPageSize(), filtered.size());
        return new PageImpl<>(filtered.subList(from, to),
                PageRequest.of(pageable.getPageNumber(), pageable.getPageSize()), filtered.size());
    }

    /** Trạng thái hiển thị: đợt OPEN quá ngày kết thúc coi như đã đóng (hết thời gian), không đổi trạng thái lưu. */
    static boolean isClosedByTime(DonationCampaign campaign) {
        return campaign.getStatus() == DonationCampaignStatus.OPEN
                && campaign.getEndDate() != null && campaign.getEndDate().isBefore(LocalDate.now());
    }

    private static String effectiveStatus(DonationCampaign campaign) {
        if (isClosedByTime(campaign)) {
            return "CLOSED";
        }
        return campaign.getStatus() == null ? "OPEN" : campaign.getStatus().name();
    }

    @Transactional(readOnly = true)
    public List<DonationCampaignResponse> listActive() {
        LocalDate today = LocalDate.now();
        return campaigns.findAll().stream()
                .filter(c -> c.getStatus() == null || c.getStatus() == DonationCampaignStatus.OPEN)
                .filter(c -> !c.getStartDate().isAfter(today))
                .filter(c -> c.getEndDate() == null || !c.getEndDate().isBefore(today))
                .map(this::toResponse)
                .toList();
    }

    /** UC038: mở đợt đóng góp từ trạng thái soạn; ngày kết thúc không được đã qua. */
    public DonationCampaignResponse open(Integer id) {
        DonationCampaign campaign = load(id);
        if (campaign.getStatus() != DonationCampaignStatus.DRAFT) {
            throw new InvalidRequestException("Only a draft donation campaign can be opened");
        }
        requireRange(campaign.getStartDate(), campaign.getEndDate());
        if (campaign.getEndDate() != null && campaign.getEndDate().isBefore(LocalDate.now())) {
            throw new InvalidRequestException("End date must not be before today");
        }
        campaign.setStatus(DonationCampaignStatus.OPEN);
        DonationCampaign saved = campaigns.save(campaign);
        history.recordAction("DonationCampaign", saved.getId(), "OPEN", "status: DRAFT -> OPEN");
        return toResponse(saved);
    }

    /** UC038: đóng đợt đang mở; đã đăng ký trước khi đóng vẫn nộp tiếp được (UC044). */
    public DonationCampaignResponse close(Integer id) {
        DonationCampaign campaign = load(id);
        if (campaign.getStatus() != DonationCampaignStatus.OPEN) {
            throw new InvalidRequestException("Only an open donation campaign can be closed");
        }
        campaign.setStatus(DonationCampaignStatus.CLOSED);
        DonationCampaign saved = campaigns.save(campaign);
        history.recordAction("DonationCampaign", saved.getId(), "CLOSE", "status: OPEN -> CLOSED");
        return toResponse(saved);
    }

    /** UC038: đóng đợt còn soạn chuyển sang đã hủy soạn (không phải đã đóng). */
    public DonationCampaignResponse cancelDraft(Integer id) {
        DonationCampaign campaign = load(id);
        if (campaign.getStatus() != DonationCampaignStatus.DRAFT) {
            throw new InvalidRequestException("Only a draft donation campaign can be cancelled");
        }
        campaign.setStatus(DonationCampaignStatus.DRAFT_CANCELLED);
        DonationCampaign saved = campaigns.save(campaign);
        history.recordAction("DonationCampaign", saved.getId(), "CANCEL_DRAFT",
                "status: DRAFT -> DRAFT_CANCELLED");
        return toResponse(saved);
    }

    private com.bluemoon.apartment.domain.entity.DonationType resolveDonationType(Integer donationTypeId) {
        if (donationTypeId == null) {
            return null;
        }
        var type = donationTypes.findById(donationTypeId)
                .orElseThrow(() -> new EntityNotFoundException("Donation type not found with id: " + donationTypeId));
        if (Boolean.FALSE.equals(type.getActive())) {
            throw new InvalidRequestException("Donation type is no longer applied");
        }
        return type;
    }

    public DonationCampaignResponse update(Integer id, DonationCampaignRequest request) {
        DonationCampaign campaign = load(id);
        // C2 (UC038): sửa đợt trên phiên bản cũ bị chặn.
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(request.version(), campaign.getVersion(), "Donation campaign");
        if (campaign.getStatus() == DonationCampaignStatus.CLOSED
                || campaign.getStatus() == DonationCampaignStatus.DRAFT_CANCELLED) {
            throw new InvalidRequestException("A closed donation campaign cannot be updated");
        }
        requireValidRange(request);

        String oldName = campaign.getName();
        LocalDate oldStart = campaign.getStartDate();
        LocalDate oldEnd = campaign.getEndDate();
        Double oldTarget = campaign.getTargetAmount();
        Integer oldTypeId = campaign.getDonationType() == null ? null : campaign.getDonationType().getId();

        if (campaign.getStatus() == DonationCampaignStatus.OPEN) {
            if (!java.util.Objects.equals(oldName, request.name())) {
                throw new InvalidRequestException("Campaign name cannot be changed while the campaign is open");
            }
            if (!java.util.Objects.equals(oldStart, request.startDate())) {
                throw new InvalidRequestException(
                        "Start date cannot be changed while the campaign is open");
            }
            if (request.donationTypeId() != null && !request.donationTypeId().equals(oldTypeId)) {
                throw new InvalidRequestException(
                        "Donation type cannot be changed while the campaign is open");
            }
            if (!java.util.Objects.equals(oldEnd, request.endDate())) {
                if (request.endDate() == null || (oldEnd != null && request.endDate().isBefore(oldEnd))) {
                    throw new InvalidRequestException("End date can only be extended while the campaign is open");
                }
                if (request.endDate().isBefore(LocalDate.now())) {
                    throw new InvalidRequestException("End date must not be before today");
                }
            }
        }

        campaign.setName(request.name());
        campaign.setDescription(request.description());
        campaign.setStartDate(request.startDate());
        campaign.setEndDate(request.endDate());
        campaign.setTargetAmount(request.targetAmount());
        if (request.donationTypeId() != null) {
            campaign.setDonationType(resolveDonationType(request.donationTypeId()));
        }
        DonationCampaign saved = campaigns.save(campaign);

        history.recordAction("DonationCampaign", saved.getId(), "UPDATE",
                "name: " + oldName + " -> " + saved.getName()
                        + "; startDate: " + oldStart + " -> " + saved.getStartDate()
                        + "; endDate: " + oldEnd + " -> " + saved.getEndDate()
                        + "; targetAmount: " + oldTarget + " -> " + saved.getTargetAmount()
                        + "; donationType: " + oldTypeId + " -> "
                        + (saved.getDonationType() == null ? null : saved.getDonationType().getId()));
        return toResponse(saved);
    }

    public void delete(Integer id) {
        load(id);
        Double total = donations.sumDonationsForCampaign(id);
        if (total != null && total > 0) {
            throw new InvalidRequestException("Cannot delete campaign that has donations");
        }
        campaigns.deleteById(id);
        history.recordAction("DonationCampaign", id, "DELETE");
    }

    private DonationCampaignResponse toResponse(DonationCampaign campaign) {
        Double totalDonated = donations.sumDonationsForCampaign(campaign.getId());
        if (totalDonated == null) {
            totalDonated = 0.0;
        }
        Double remaining = campaign.getTargetAmount() != null
                ? campaign.getTargetAmount() - totalDonated
                : null;
        var paidDonations = donations.findAllByDonationCampaignId(campaign.getId()).stream()
                .filter(d -> d.getRegistrationStatus() == null
                        || d.getRegistrationStatus() == DonationRegistrationStatus.PAID)
                .toList();
        int donationCount = paidDonations.size();
        long distinctDonorHouseholds = paidDonations.stream()
                .map(d -> d.getHousehold().getId()).distinct().count();
        boolean active = (campaign.getStatus() == null || campaign.getStatus() == DonationCampaignStatus.OPEN)
                && (campaign.getEndDate() == null || !campaign.getEndDate().isBefore(LocalDate.now()));
        return new DonationCampaignResponse(
                campaign.getId(),
                campaign.getName(),
                campaign.getDescription(),
                campaign.getStartDate(),
                campaign.getEndDate(),
                campaign.getTargetAmount(),
                totalDonated,
                remaining,
                (int) distinctDonorHouseholds,
                active,
                campaign.getCreatedBy(),
                campaign.getCreatedAt(),
                campaign.getStatus(),
                campaign.getDonationType() == null ? null : campaign.getDonationType().getId(),
                campaign.getDonationType() == null ? null : campaign.getDonationType().getName(),
                isClosedByTime(campaign),
                effectiveStatus(campaign),
                campaign.getVersion());
    }

    private DonationCampaign load(Integer id) {
        return campaigns.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Donation campaign not found with id: " + id));
    }

    private void requireValidRange(DonationCampaignRequest request) {
        requireRange(request.startDate(), request.endDate());
    }

    private void requireRange(LocalDate start, LocalDate end) {
        if (end != null && start != null && start.isAfter(end)) {
            throw new InvalidRequestException("Start date must be before end date");
        }
    }
}
