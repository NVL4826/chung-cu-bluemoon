package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.stats.CampaignPerformanceStats;
import com.bluemoon.apartment.api.stats.DonationMonthStats;
import com.bluemoon.apartment.api.stats.HouseholdPaymentStats;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class StatsService {
    private final DonationRepository donations;
    private final HouseholdRepository households;
    private final DonationCampaignRepository campaigns;

    public StatsService(DonationRepository donations, HouseholdRepository households,
                        DonationCampaignRepository campaigns) {
        this.donations = donations;
        this.households = households;
        this.campaigns = campaigns;
    }

    public HouseholdPaymentStats householdPaymentByMonth(int month, int year) {
        YearMonth ym = monthRange(month, year);
        int totalHouseholds = households.findAll().size();

        long paidHouseholds = donations.findAllByDonationDateBetween(ym.atDay(1), ym.atEndOfMonth()).stream()
                .map(d -> d.getHousehold().getId())
                .distinct()
                .count();

        double paidPercentage = totalHouseholds > 0
                ? (double) paidHouseholds / totalHouseholds * 100
                : 0;
        return new HouseholdPaymentStats(
                month, year, totalHouseholds, (int) paidHouseholds,
                totalHouseholds - (int) paidHouseholds, paidPercentage);
    }

    public DonationMonthStats monthlyDonationStats(int month, int year) {
        YearMonth ym = monthRange(month, year);
        List<Donation> inMonth = donations.findAllByDonationDateBetween(ym.atDay(1), ym.atEndOfMonth());
        if (inMonth.isEmpty()) {
            return new DonationMonthStats(month, year, 0, 0, 0, 0, 0);
        }

        double total = inMonth.stream().mapToDouble(Donation::getAmount).sum();
        double highest = inMonth.stream().mapToDouble(Donation::getAmount).max().orElse(0);
        double lowest = inMonth.stream().mapToDouble(Donation::getAmount).min().orElse(0);
        return new DonationMonthStats(
                month, year, total, total / inMonth.size(), highest, lowest, inMonth.size());
    }

    /** Every campaign appears, even with no donations inside the range. */
    public List<CampaignPerformanceStats> campaignPerformance(LocalDate startDate, LocalDate endDate) {
        List<Donation> inRange = donations.findAllByDonationDateBetween(startDate, endDate);
        double totalAmount = inRange.stream().mapToDouble(Donation::getAmount).sum();

        Map<Integer, List<Donation>> byCampaign = inRange.stream()
                .collect(Collectors.groupingBy(d -> d.getDonationCampaign().getId()));

        List<CampaignPerformanceStats> results = new ArrayList<>();
        for (DonationCampaign campaign : campaigns.findAll()) {
            List<Donation> own = byCampaign.getOrDefault(campaign.getId(), List.of());
            double campaignTotal = own.stream().mapToDouble(Donation::getAmount).sum();
            double percentage = totalAmount > 0 ? (campaignTotal / totalAmount) * 100 : 0;
            results.add(new CampaignPerformanceStats(
                    campaign.getId(),
                    campaign.getName(),
                    campaignTotal,
                    own.size(),
                    campaign.getStartDate(),
                    campaign.getEndDate(),
                    percentage));
        }
        return results;
    }

    private YearMonth monthRange(int month, int year) {
        if (month < 1 || month > 12) {
            throw new InvalidRequestException("Month must be between 1 and 12");
        }
        return YearMonth.of(year, month);
    }
}
