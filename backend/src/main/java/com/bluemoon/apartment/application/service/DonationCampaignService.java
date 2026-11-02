package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.DonationCampaignRequest;
import com.bluemoon.apartment.api.response.DonationCampaignResponse;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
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
    private final HistoryRecordService history;

    public DonationCampaignService(DonationCampaignRepository campaigns, DonationRepository donations,
                                   HistoryRecordService history) {
        this.campaigns = campaigns;
        this.donations = donations;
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
        return campaigns.loadActiveCampaigns().stream().map(this::toResponse).toList();
    }

    public DonationCampaignResponse update(Integer id, DonationCampaignRequest request) {
        DonationCampaign campaign = load(id);
        requireValidRange(request);

        campaign.setName(request.name());
        campaign.setDescription(request.description());
        campaign.setStartDate(request.startDate());
        campaign.setEndDate(request.endDate());
        campaign.setTargetAmount(request.targetAmount());
        DonationCampaign saved = campaigns.save(campaign);

        history.recordAction("DonationCampaign", saved.getId(), "UPDATE");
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
        int donationCount = donations.findAllByDonationCampaignId(campaign.getId()).size();
        boolean active = campaign.getEndDate() == null || !campaign.getEndDate().isBefore(LocalDate.now());
        return new DonationCampaignResponse(
                campaign.getId(),
                campaign.getName(),
                campaign.getDescription(),
                campaign.getStartDate(),
                campaign.getEndDate(),
                campaign.getTargetAmount(),
                totalDonated,
                remaining,
                donationCount,
                active,
                campaign.getCreatedBy(),
                campaign.getCreatedAt());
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
