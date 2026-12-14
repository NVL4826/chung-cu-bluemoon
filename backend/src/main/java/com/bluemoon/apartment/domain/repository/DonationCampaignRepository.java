package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.DonationCampaign;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDate;
import java.util.List;

public interface DonationCampaignRepository extends JpaRepository<DonationCampaign, Integer> {
    List<DonationCampaign> findAllByStartDateBeforeAndEndDateAfter(LocalDate from, LocalDate to);

    /** UC029: các đợt đóng góp thuộc loại này. */
    List<DonationCampaign> findAllByDonationTypeId(Integer donationTypeId);

    /** Campaigns with no end date yet, or ending today or later (start date is not filtered). */
    @Query("""
            SELECT c FROM DonationCampaign c
            WHERE c.endDate IS NULL OR c.endDate >= CURRENT_DATE
            """)
    List<DonationCampaign> loadActiveCampaigns();
}
