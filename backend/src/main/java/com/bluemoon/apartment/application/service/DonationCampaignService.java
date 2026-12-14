package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.DonationCampaignRequest;
import com.bluemoon.apartment.api.response.DonationCampaignResponse;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.DonationTypeRepository;
import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;
import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;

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
        DonationCampaign saved = campaigns.save(DonationCampaign.builder()
                .name(request.name())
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

    /** UC038: mở đợt đóng góp từ trạng thái soạn. */
    public DonationCampaignResponse open(Integer id) {
        DonationCampaign campaign = load(id);
        if (campaign.getStatus() != DonationCampaignStatus.DRAFT) {
            throw new InvalidRequestException("Only a draft donation campaign can be opened");
        }
        campaign.setStatus(DonationCampaignStatus.OPEN);
        return toResponse(campaigns.save(campaign));
    }

    /** UC038: đóng đợt đóng góp; đã đăng ký trước khi đóng vẫn nộp tiếp được (UC044). */
    public DonationCampaignResponse close(Integer id) {
        DonationCampaign campaign = load(id);
        if (campaign.getStatus() != DonationCampaignStatus.OPEN
                && campaign.getStatus() != null) {
            throw new InvalidRequestException("Only an open donation campaign can be closed");
        }
        campaign.setStatus(DonationCampaignStatus.CLOSED);
        return toResponse(campaigns.save(campaign));
    }

    /** UC038: đóng đợt còn soạn chuyển sang đã hủy soạn (không phải đã đóng). */
    public DonationCampaignResponse cancelDraft(Integer id) {
        DonationCampaign campaign = load(id);
        if (campaign.getStatus() != DonationCampaignStatus.DRAFT) {
            throw new InvalidRequestException("Only a draft donation campaign can be cancelled");
        }
        campaign.setStatus(DonationCampaignStatus.DRAFT_CANCELLED);
        return toResponse(campaigns.save(campaign));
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
        if (campaign.getStatus() == DonationCampaignStatus.CLOSED
                || campaign.getStatus() == DonationCampaignStatus.DRAFT_CANCELLED) {
            throw new InvalidRequestException("A closed donation campaign cannot be updated");
        }
        requireValidRange(request);

        String oldName = campaign.getName();
        LocalDate oldStart = campaign.getStartDate();
        LocalDate oldEnd = campaign.getEndDate();
        Double oldTarget = campaign.getTargetAmount();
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
                        + "; targetAmount: " + oldTarget + " -> " + saved.getTargetAmount());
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
                campaign.getDonationType() == null ? null : campaign.getDonationType().getId());
    }

    private DonationCampaign load(Integer id) {
        return campaigns.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Donation campaign not found with id: " + id));
    }

    private void requireValidRange(DonationCampaignRequest request) {
        if (request.endDate() != null && request.startDate() != null
                && request.startDate().isAfter(request.endDate())) {
            throw new InvalidRequestException("Start date must be before end date");
        }
    }
}
