package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.Donation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface DonationRepository extends JpaRepository<Donation, Integer> {
    List<Donation> findAllByHouseholdId(Integer householdId);

    List<Donation> findAllByDonationCampaignId(Integer donationCampaignId);

    List<Donation> findAllByDonationCampaignIdAndHouseholdIdAndRegistrationStatusIn(
            Integer donationCampaignId, Integer householdId,
            java.util.Collection<com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus> statuses);

    List<Donation> findAllByDonationDateBetween(LocalDate startDate, LocalDate endDate);

    /** Total donated to a campaign; 0.0 when the campaign received nothing. */
    @Query("""
            SELECT COALESCE(SUM(d.amount), 0.0) FROM Donation d
            WHERE d.donationCampaign.id = :campaignId AND d.registrationStatus = com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus.PAID
            """)
    Double sumDonationsForCampaign(@Param("campaignId") Integer campaignId);
}
