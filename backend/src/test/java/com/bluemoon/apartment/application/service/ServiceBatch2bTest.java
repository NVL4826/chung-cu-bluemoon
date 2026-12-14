package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.DonationCampaignRequest;
import com.bluemoon.apartment.api.request.DonationRequest;
import com.bluemoon.apartment.api.request.UserCreateRequest;
import com.bluemoon.apartment.common.error.DuplicateDataException;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.ResidentRepository;
import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ServiceBatch2bTest {

    private static Household household(int id) {
        return Household.builder().id(id).householdCode("HH" + id).apartmentNumber("A-" + id)
                .areaM2(50.0).address("1 Street").ownerName("Owner").phoneNumber("0909").build();
    }

    private static DonationCampaign campaign(int id, String name, LocalDate end) {
        return DonationCampaign.builder().id(id).name(name).description("d")
                .startDate(LocalDate.of(2026, 1, 1)).endDate(end).targetAmount(1000.0).build();
    }

    private static Donation donation(int id, Household household, DonationCampaign campaign, double amount, LocalDate date) {
        return Donation.builder().id(id).household(household).donationCampaign(campaign)
                .amount(amount).donationDate(date).build();
    }

    // ---------- DonationCampaign ----------

    @Test
    void campaignRangeValidationAndDeleteGuard() {
        DonationCampaignRepository campaigns = mock(DonationCampaignRepository.class);
        DonationRepository donations = mock(DonationRepository.class);
        DonationCampaignService service = new DonationCampaignService(campaigns, donations, mock(com.bluemoon.apartment.domain.repository.DonationTypeRepository.class), mock(HistoryRecordService.class));

        var ex = assertThrows(InvalidRequestException.class, () -> service.create(
                new DonationCampaignRequest("C", "d", LocalDate.of(2026, 12, 31), LocalDate.of(2026, 1, 1), 100.0)));
        assertEquals("Start date must be before end date", ex.getMessage());

        when(campaigns.findById(1)).thenReturn(Optional.of(campaign(1, "Trees", null)));
        when(donations.sumDonationsForCampaign(1)).thenReturn(10.0);
        var blocked = assertThrows(InvalidRequestException.class, () -> service.delete(1));
        assertEquals("Cannot delete campaign that has donations", blocked.getMessage());
    }

    @Test
    void campaignOpenRequiresDraftAndUnexpiredEndDate() {
        DonationCampaignRepository campaigns = mock(DonationCampaignRepository.class);
        DonationCampaignService service = new DonationCampaignService(campaigns, mock(DonationRepository.class),
                mock(com.bluemoon.apartment.domain.repository.DonationTypeRepository.class),
                mock(HistoryRecordService.class));
        DonationCampaign draft = DonationCampaign.builder().id(1).name("Trees").description("d")
                .startDate(LocalDate.now().minusDays(1)).endDate(LocalDate.now().plusDays(5))
                .targetAmount(1000.0).status(DonationCampaignStatus.DRAFT).build();
        when(campaigns.findById(1)).thenReturn(Optional.of(draft));
        when(campaigns.save(any())).thenAnswer(inv -> inv.getArgument(0));

        assertEquals(DonationCampaignStatus.OPEN, service.open(1).status());
        assertThrows(InvalidRequestException.class, () -> service.open(1));

        DonationCampaign expired = DonationCampaign.builder().id(2).name("Old").description("d")
                .startDate(LocalDate.now().minusDays(5)).endDate(LocalDate.now().minusDays(1))
                .targetAmount(1000.0).status(DonationCampaignStatus.DRAFT).build();
        when(campaigns.findById(2)).thenReturn(Optional.of(expired));
        assertEquals("End date must not be before today",
                assertThrows(InvalidRequestException.class, () -> service.open(2)).getMessage());

        DonationCampaign draft2 = DonationCampaign.builder().id(3).name("New").description("d")
                .startDate(LocalDate.now()).endDate(LocalDate.now().plusDays(5))
                .targetAmount(1000.0).status(DonationCampaignStatus.DRAFT).build();
        when(campaigns.findById(3)).thenReturn(Optional.of(draft2));
        assertEquals(DonationCampaignStatus.DRAFT_CANCELLED, service.cancelDraft(3).status());

        DonationCampaign open = DonationCampaign.builder().id(4).name("Open").description("d")
                .startDate(LocalDate.now()).endDate(LocalDate.now().plusDays(5))
                .targetAmount(1000.0).status(DonationCampaignStatus.OPEN).build();
        when(campaigns.findById(4)).thenReturn(Optional.of(open));
        assertEquals(DonationCampaignStatus.CLOSED, service.close(4).status());
        assertThrows(InvalidRequestException.class, () -> service.close(4));
    }

    @Test
    void openCampaignOnlyAllowsDescriptionTargetAndEndDateExtension() {
        DonationCampaignRepository campaigns = mock(DonationCampaignRepository.class);
        DonationCampaignService service = new DonationCampaignService(campaigns, mock(DonationRepository.class),
                mock(com.bluemoon.apartment.domain.repository.DonationTypeRepository.class),
                mock(HistoryRecordService.class));
        LocalDate start = LocalDate.now().minusDays(1);
        LocalDate end = LocalDate.now().plusDays(5);
        DonationCampaign open = DonationCampaign.builder().id(1).name("Trees").description("d")
                .startDate(start).endDate(end).targetAmount(1000.0)
                .status(DonationCampaignStatus.OPEN).build();
        when(campaigns.findById(1)).thenReturn(Optional.of(open));
        when(campaigns.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var extended = service.update(1, new DonationCampaignRequest("Trees", "new appeal",
                start, end.plusDays(10), 2000.0));
        assertEquals(end.plusDays(10), extended.endDate());
        assertEquals(2000.0, extended.targetAmount());

        assertEquals("Campaign name cannot be changed while the campaign is open",
                assertThrows(InvalidRequestException.class, () -> service.update(1,
                        new DonationCampaignRequest("Other", "d", start, end.plusDays(10), 2000.0)))
                        .getMessage());
        assertEquals("Start date cannot be changed while the campaign is open",
                assertThrows(InvalidRequestException.class, () -> service.update(1,
                        new DonationCampaignRequest("Trees", "d", start.plusDays(1), end.plusDays(10), 2000.0)))
                        .getMessage());
        assertEquals("End date can only be extended while the campaign is open",
                assertThrows(InvalidRequestException.class, () -> service.update(1,
                        new DonationCampaignRequest("Trees", "d", start, end.minusDays(1), 2000.0)))
                        .getMessage());
    }

    @Test
    void campaignResponseDerivesTotalsRemainingAndActive() {
        DonationCampaignRepository campaigns = mock(DonationCampaignRepository.class);
        DonationRepository donations = mock(DonationRepository.class);
        DonationCampaignService service = new DonationCampaignService(campaigns, donations, mock(com.bluemoon.apartment.domain.repository.DonationTypeRepository.class), mock(HistoryRecordService.class));

        when(campaigns.findById(1)).thenReturn(Optional.of(campaign(1, "Trees", LocalDate.now().plusDays(5))));
        when(donations.sumDonationsForCampaign(1)).thenReturn(250.0);
        when(donations.findAllByDonationCampaignId(1)).thenReturn(List.of(
                donation(1, household(1), campaign(1, "Trees", null), 100.0, LocalDate.now()),
                donation(2, household(2), campaign(1, "Trees", null), 150.0, LocalDate.now())));

        var response = service.getById(1);
        assertEquals(250.0, response.totalDonated());
        assertEquals(750.0, response.remainingAmount());
        assertEquals(2, response.totalDonors());
        assertTrue(response.isActive());
    }

    // ---------- Donation ----------

    @Test
    void donationToEndedCampaignRejected() {
        DonationRepository donations = mock(DonationRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        DonationCampaignRepository campaigns = mock(DonationCampaignRepository.class);
        DonationService service = new DonationService(donations, households, campaigns, mock(com.bluemoon.apartment.domain.repository.QrTransactionRepository.class), mock(HistoryRecordService.class));

        when(households.findById(1)).thenReturn(Optional.of(household(1)));
        when(campaigns.findById(2)).thenReturn(Optional.of(campaign(2, "Old", LocalDate.of(2020, 1, 1))));

        var ex = assertThrows(InvalidRequestException.class, () -> service.create(
                new DonationRequest(1, 2, 50.0, LocalDate.now())));
        assertEquals("Cannot donate to a campaign that has ended", ex.getMessage());
    }

    @Test
    void donationMonthlyAggregates() {
        DonationRepository donations = mock(DonationRepository.class);
        DonationService service = new DonationService(donations, mock(HouseholdRepository.class),
                mock(DonationCampaignRepository.class),
                mock(com.bluemoon.apartment.domain.repository.QrTransactionRepository.class),
                mock(HistoryRecordService.class));

        DonationCampaign trees = campaign(1, "Trees", null);
        LocalDate start = LocalDate.of(2026, 12, 1);
        LocalDate end = LocalDate.of(2026, 12, 31);
        when(donations.findAllByDonationDateBetween(start, end)).thenReturn(List.of(
                donation(1, household(1), trees, 100.0, LocalDate.of(2026, 12, 2)),
                donation(2, household(1), trees, 50.0, LocalDate.of(2026, 12, 3)),
                donation(3, household(2), trees, 30.0, LocalDate.of(2026, 12, 4))));

        var total = service.monthlyTotal(12, 2026);
        assertEquals(180.0, total.totalAmount());
        assertEquals(3, total.totalDonations());
        assertEquals(2, total.uniqueDonors());
        assertEquals(60.0, total.averageAmount());

        var breakdown = service.householdBreakdownByMonth(12, 2026);
        assertEquals(180.0, breakdown.totalAmount());
        assertEquals(2, breakdown.participatingHouseholds());
        assertEquals(150.0, breakdown.householdDetails().get(0).totalAmount());
        assertEquals(2, breakdown.householdDetails().get(0).donationCount());

        var summaries = service.campaignSummaries("2026-12-01", "2026-12-31");
        assertEquals(1, summaries.size());
        assertEquals(2, summaries.get(0).donorCount());
        assertEquals(60.0, summaries.get(0).averageAmount());
    }

    // ---------- Stats ----------

    @Test
    void statsServicePaymentMonthlyAndCampaignCoverage() {
        DonationRepository donations = mock(DonationRepository.class);
        HouseholdRepository households = mock(HouseholdRepository.class);
        DonationCampaignRepository campaigns = mock(DonationCampaignRepository.class);
        StatsService service = new StatsService(donations, households, campaigns);

        when(households.findAll()).thenReturn(List.of(household(1), household(2), household(3), household(4)));
        when(campaigns.findAll()).thenReturn(List.of(campaign(1, "Trees", null), campaign(2, "Books", null)));

        LocalDate start = LocalDate.of(2026, 12, 1);
        LocalDate end = LocalDate.of(2026, 12, 31);
        List<Donation> monthDonations = List.of(
                donation(1, household(1), campaign(1, "Trees", null), 100.0, LocalDate.of(2026, 12, 2)),
                donation(2, household(1), campaign(1, "Trees", null), 50.0, LocalDate.of(2026, 12, 3)),
                donation(3, household(2), campaign(1, "Trees", null), 30.0, LocalDate.of(2026, 12, 4)));
        when(donations.findAllByDonationDateBetween(start, end)).thenReturn(monthDonations);

        var payment = service.householdPaymentByMonth(12, 2026);
        assertEquals(4, payment.totalHouseholds());
        assertEquals(2, payment.paidHouseholds());
        assertEquals(2, payment.unpaidHouseholds());
        assertEquals(50.0, payment.paidPercentage());

        var monthly = service.monthlyDonationStats(12, 2026);
        assertEquals(180.0, monthly.totalAmount());
        assertEquals(100.0, monthly.highestDonation());
        assertEquals(30.0, monthly.lowestDonation());
        assertEquals(60.0, monthly.averageAmount());

        var performances = service.campaignPerformance(start, end);
        assertEquals(2, performances.size());
        assertEquals(100.0, performances.get(0).percentage());
        assertEquals(0.0, performances.get(1).totalAmount());
        assertEquals(0.0, performances.get(1).percentage());
    }

    @Test
    void statsServiceEmptyMonthIsZeroes() {
        DonationRepository donations = mock(DonationRepository.class);
        StatsService service = new StatsService(donations, mock(HouseholdRepository.class),
                mock(DonationCampaignRepository.class));
        when(donations.findAllByDonationDateBetween(any(), any())).thenReturn(List.of());

        var monthly = service.monthlyDonationStats(1, 2020);
        assertEquals(0.0, monthly.totalAmount());
        assertEquals(0, monthly.donationCount());
    }

    // ---------- UserService (admin) ----------

    @Test
    void adminUserCreateHonoursRolesButRejectsDuplicates() {
        AppUserRepository users = mock(AppUserRepository.class);
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
        UserService service = new UserService(users, encoder, mock(ResidentRepository.class), mock(ResidencyService.class));

        when(users.existsByUsername("boss")).thenReturn(false);
        when(users.existsByEmail("boss@x.c")).thenReturn(false);
        when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var created = service.create(new UserCreateRequest(
                "boss", "secret-password", "boss@x.c", "Boss", Set.of(UserRole.ADMIN)));
        assertEquals(Set.of(UserRole.ADMIN), created.roles());
        assertTrue(encoder.matches("secret-password", created.roles() == null ? "" : passwordOf(users, created)));

        when(users.existsByUsername("boss")).thenReturn(true);
        var duplicate = assertThrows(DuplicateDataException.class, () -> service.create(
                new UserCreateRequest("boss", "secret-password", "other@x.c", "Boss", null)));
        assertEquals("Username already exists", duplicate.getMessage());
        assertEquals(409, duplicate.getStatus().value());
    }

    private String passwordOf(AppUserRepository users, com.bluemoon.apartment.api.response.UserResponse response) {
        // The response intentionally carries no password, so verify via the saved entity instead.
        org.mockito.ArgumentCaptor<com.bluemoon.apartment.domain.entity.AppUser> captor =
                org.mockito.ArgumentCaptor.forClass(com.bluemoon.apartment.domain.entity.AppUser.class);
        verify(users).save(captor.capture());
        return captor.getValue().getPassword();
    }

    @Test
    void adminUserLookupMissingIs404() {
        AppUserRepository users = mock(AppUserRepository.class);
        UserService service = new UserService(users, new BCryptPasswordEncoder(), mock(ResidentRepository.class), mock(ResidencyService.class));
        when(users.findByUsername("ghost")).thenReturn(Optional.empty());

        var ex = assertThrows(EntityNotFoundException.class, () -> service.getByUsername("ghost"));
        assertEquals("User not found with username: ghost", ex.getMessage());
        assertFalse(ex.getStatus().is2xxSuccessful());
    }
}
