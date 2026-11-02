package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.DonationRequest;
import com.bluemoon.apartment.api.response.DonationCampaignSummary;
import com.bluemoon.apartment.api.response.DonationMonthlyTotal;
import com.bluemoon.apartment.api.response.DonationResponse;
import com.bluemoon.apartment.api.response.HouseholdDonationBreakdown;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@Transactional
public class DonationService {
    private final DonationRepository donations;
    private final HouseholdRepository households;
    private final DonationCampaignRepository campaigns;
    private final HistoryRecordService history;

    public DonationService(DonationRepository donations, HouseholdRepository households,
                           DonationCampaignRepository campaigns, HistoryRecordService history) {
        this.donations = donations;
        this.households = households;
        this.campaigns = campaigns;
        this.history = history;
    }

    public DonationResponse create(DonationRequest request) {
        Household household = households.findById(request.householdId())
                .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + request.householdId()));
        DonationCampaign campaign = campaigns.findById(request.donationCampaignId())
                .orElseThrow(() -> new EntityNotFoundException("Donation campaign not found with id: " + request.donationCampaignId()));

        if (campaign.getEndDate() != null && campaign.getEndDate().isBefore(LocalDate.now())) {
            throw new InvalidRequestException("Cannot donate to a campaign that has ended");
        }

        Donation saved = donations.save(Donation.builder()
                .household(household)
                .donationCampaign(campaign)
                .amount(request.amount())
                .donationDate(request.donationDate() != null ? request.donationDate() : LocalDate.now())
                .createdBy(CurrentUser.currentUsername())
                .build());
        history.recordAction("Donation", saved.getId(), "CREATE");
        return ResponseMappers.toDonationResponse(saved);
    }

    @Transactional(readOnly = true)
    public DonationResponse getById(Integer id) {
        return donations.findById(id)
                .map(ResponseMappers::toDonationResponse)
                .orElseThrow(() -> new EntityNotFoundException("Donation not found with id: " + id));
    }

    @Transactional(readOnly = true)
    public Page<DonationResponse> listAll(Pageable pageable) {
        return donations.findAll(pageable).map(ResponseMappers::toDonationResponse);
    }

    @Transactional(readOnly = true)
    public List<DonationResponse> listByHousehold(Integer householdId) {
        if (!households.existsById(householdId)) {
            throw new EntityNotFoundException("Household not found with id: " + householdId);
        }
        return donations.findAllByHouseholdId(householdId).stream()
                .map(ResponseMappers::toDonationResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<DonationResponse> listByCampaign(Integer campaignId) {
        if (!campaigns.existsById(campaignId)) {
            throw new EntityNotFoundException("Donation campaign not found with id: " + campaignId);
        }
        return donations.findAllByDonationCampaignId(campaignId).stream()
                .map(ResponseMappers::toDonationResponse).toList();
    }

    public DonationResponse update(Integer id, DonationRequest request) {
        Donation donation = donations.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Donation not found with id: " + id));

        donation.setAmount(request.amount());
        if (request.donationDate() != null) {
            donation.setDonationDate(request.donationDate());
        }
        Donation saved = donations.save(donation);
        history.recordAction("Donation", saved.getId(), "UPDATE");
        return ResponseMappers.toDonationResponse(saved);
    }

    public void delete(Integer id) {
        donations.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Donation not found with id: " + id));
        donations.deleteById(id);
        history.recordAction("Donation", id, "DELETE");
    }

    @Transactional(readOnly = true)
    public HouseholdDonationBreakdown householdBreakdownByMonth(Integer month, Integer year) {
        YearMonth ym = monthRange(month, year);
        List<Donation> inMonth = donations.findAllByDonationDateBetween(ym.atDay(1), ym.atEndOfMonth());

        Map<Integer, List<Donation>> byHousehold = inMonth.stream()
                .collect(Collectors.groupingBy(d -> d.getHousehold().getId(), LinkedHashMap::new, Collectors.toList()));

        List<HouseholdDonationBreakdown.HouseholdDonationDetail> details = byHousehold.entrySet().stream()
                .map(entry -> {
                    List<Donation> own = entry.getValue();
                    double total = own.stream().mapToDouble(Donation::getAmount).sum();
                    return new HouseholdDonationBreakdown.HouseholdDonationDetail(
                            entry.getKey(),
                            own.get(0).getHousehold().getHouseholdCode(),
                            own.get(0).getHousehold().getApartmentNumber(),
                            total,
                            own.size());
                })
                .toList();

        double totalAmount = inMonth.stream().mapToDouble(Donation::getAmount).sum();
        return new HouseholdDonationBreakdown(
                month, year, details, totalAmount, inMonth.size(), details.size());
    }

    @Transactional(readOnly = true)
    public DonationMonthlyTotal monthlyTotal(Integer month, Integer year) {
        YearMonth ym = monthRange(month, year);
        List<Donation> inMonth = donations.findAllByDonationDateBetween(ym.atDay(1), ym.atEndOfMonth());

        double totalAmount = inMonth.stream().mapToDouble(Donation::getAmount).sum();
        long uniqueDonors = inMonth.stream().map(d -> d.getHousehold().getId()).distinct().count();
        return new DonationMonthlyTotal(
                month, year, totalAmount, inMonth.size(), (int) uniqueDonors,
                inMonth.isEmpty() ? 0.0 : totalAmount / inMonth.size());
    }

    @Transactional(readOnly = true)
    public List<DonationCampaignSummary> campaignSummaries(String startDate, String endDate) {
        LocalDate start = parseDate(startDate);
        LocalDate end = parseDate(endDate);
        List<Donation> inRange = donations.findAllByDonationDateBetween(start, end);

        Map<Integer, List<Donation>> byCampaign = inRange.stream()
                .collect(Collectors.groupingBy(d -> d.getDonationCampaign().getId(), LinkedHashMap::new, Collectors.toList()));

        return byCampaign.entrySet().stream()
                .map(entry -> {
                    List<Donation> own = entry.getValue();
                    double total = own.stream().mapToDouble(Donation::getAmount).sum();
                    long distinctDonors = own.stream().map(d -> d.getHousehold().getId()).distinct().count();
                    return new DonationCampaignSummary(
                            entry.getKey(),
                            own.get(0).getDonationCampaign().getName(),
                            total,
                            (int) distinctDonors,
                            own.isEmpty() ? 0.0 : total / own.size());
                })
                .toList();
    }

    private YearMonth monthRange(Integer month, Integer year) {
        if (month == null || year == null || month < 1 || month > 12) {
            throw new InvalidRequestException("Month must be between 1 and 12");
        }
        return YearMonth.of(year, month);
    }

    private LocalDate parseDate(String raw) {
        try {
            return LocalDate.parse(raw);
        } catch (DateTimeParseException | NullPointerException ex) {
            throw new InvalidRequestException("Dates must be in yyyy-MM-dd format");
        }
    }
}
