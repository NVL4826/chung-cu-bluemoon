package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.QrTransaction;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.QrTransactionRepository;
import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;
import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.vocabulary.QrTransactionStatus;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** UC043: cư dân đăng ký/sửa/huỷ đóng góp tự nguyện trong hộ mình. */
class SrsNv04Uc043Test {

    private static class Fixture {
        final List<Donation> donations = new ArrayList<>();
        final DonationCampaign campaign = DonationCampaign.builder().id(3).name("Trees")
                .startDate(LocalDate.now().minusDays(1)).endDate(LocalDate.now().plusDays(5))
                .status(DonationCampaignStatus.OPEN).build();
        final Household household = Household.builder().id(1).householdCode("HH01")
                .status(HouseholdStatus.ACTIVE).build();
        final DonationRepository donationRepo = mock(DonationRepository.class);
        final QrTransactionRepository qrRepo = mock(QrTransactionRepository.class);
        final HistoryRecordService history = mock(HistoryRecordService.class);
        final DonationService service;

        Fixture() {
            DonationCampaignRepository campaigns = mock(DonationCampaignRepository.class);
            HouseholdRepository households = mock(HouseholdRepository.class);
            when(campaigns.findById(3)).thenReturn(Optional.of(campaign));
            when(households.findById(1)).thenReturn(Optional.of(household));
            when(donationRepo.findAllByDonationCampaignIdAndHouseholdIdAndRegistrationStatusIn(any(), any(), any()))
                    .thenReturn(List.of());
            when(donationRepo.save(any())).thenAnswer(inv -> {
                Donation d = inv.getArgument(0);
                if (d.getId() == null) d.setId(42);
                if (!donations.contains(d)) donations.add(d);
                return d;
            });
            when(donationRepo.findById(any())).thenAnswer(inv -> donations.stream()
                    .filter(d -> d.getId().equals(inv.getArgument(0))).findFirst());
            when(qrRepo.findAllByDonationIdAndStatusIn(any(), any())).thenReturn(List.of());
            service = new DonationService(donationRepo, households, campaigns, qrRepo, history);
        }

        Donation donation(DonationRegistrationStatus status) {
            Donation d = Donation.builder().id(42).household(household).donationCampaign(campaign)
                    .amount(50_000.0).registrationStatus(status).build();
            donations.add(d);
            return d;
        }
    }

    @Test
    void residentOnlyChangesOwnHouseholdDonation() {
        Fixture f = new Fixture();
        f.donation(DonationRegistrationStatus.REGISTERED);
        assertEquals("Donation does not belong to your household",
                assertThrows(InvalidRequestException.class,
                        () -> f.service.updateAmountForHousehold(42, 2, 60_000L)).getMessage());
        assertThrows(InvalidRequestException.class,
                () -> f.service.cancelRegistrationForHousehold(42, 2));
    }

    @Test
    void paidOrCancelledRegistrationCannotChange() {
        Fixture f = new Fixture();
        f.donation(DonationRegistrationStatus.PAID);
        assertEquals("Only a registered unpaid donation can be updated",
                assertThrows(InvalidRequestException.class,
                        () -> f.service.updateAmountForHousehold(42, 1, 60_000L)).getMessage());
        assertEquals("Only a registered unpaid donation can be cancelled",
                assertThrows(InvalidRequestException.class,
                        () -> f.service.cancelRegistrationForHousehold(42, 1)).getMessage());
    }

    @Test
    void closedOrExpiredCampaignBlocksEditing() {
        Fixture f = new Fixture();
        Donation d = f.donation(DonationRegistrationStatus.REGISTERED);
        f.campaign.setStatus(DonationCampaignStatus.CLOSED);
        assertThrows(InvalidRequestException.class,
                () -> f.service.updateAmountForHousehold(42, 1, 60_000L));

        f.campaign.setStatus(DonationCampaignStatus.OPEN);
        f.campaign.setEndDate(LocalDate.now().minusDays(1));
        assertEquals("Donation campaign has ended",
                assertThrows(InvalidRequestException.class,
                        () -> f.service.cancelRegistrationForHousehold(42, 1)).getMessage());
        assertEquals(DonationRegistrationStatus.REGISTERED, d.getRegistrationStatus());
    }

    @Test
    void unfinishedQrBlocksEditingUntilItEnds() {
        Fixture f = new Fixture();
        f.donation(DonationRegistrationStatus.REGISTERED);
        when(f.qrRepo.findAllByDonationIdAndStatusIn(eq(42), any()))
                .thenReturn(List.of(QrTransaction.builder().id(9)
                        .status(QrTransactionStatus.PENDING).build()));
        assertEquals("A QR transaction is still unfinished; the registration cannot be changed",
                assertThrows(InvalidRequestException.class,
                        () -> f.service.updateAmountForHousehold(42, 1, 60_000L)).getMessage());
    }

    @Test
    void registrationViewCoversFourStatesAndEditingIsAudited() {
        Fixture f = new Fixture();
        var empty = f.service.registrationView(3, 1);
        assertEquals("NOT_REGISTERED", empty.status());
        assertNull(empty.donationId());

        var registered = f.service.registerForHousehold(3, 1, 50_000L);
        assertEquals(DonationRegistrationStatus.REGISTERED, registered.registrationStatus());
        verify(f.history).recordAction(eq("Donation"), eq(42), eq("REGISTER"), any());

        when(f.donationRepo.findAllByDonationCampaignIdAndHouseholdIdAndRegistrationStatusIn(any(), any(), any()))
                .thenReturn(List.of(f.donations.get(0)));
        assertEquals("REGISTERED", f.service.registrationView(3, 1).status());

        var updated = f.service.updateAmountForHousehold(42, 1, 70_000L);
        assertEquals(70_000.0, updated.amount());
        verify(f.history).recordAction(eq("Donation"), eq(42), eq("UPDATE_REGISTRATION"),
                eq("amount: 50000.0 -> 70000.0"));

        var cancelled = f.service.cancelRegistrationForHousehold(42, 1);
        assertEquals(DonationRegistrationStatus.CANCELLED, cancelled.registrationStatus());
        verify(f.history).recordAction(eq("Donation"), eq(42), eq("CANCEL_REGISTRATION"), any());
        when(f.donationRepo.findAllByDonationCampaignIdAndHouseholdIdAndRegistrationStatusIn(any(), any(), any()))
                .thenReturn(List.of(f.donations.get(0)));
        assertEquals("CANCELLED", f.service.registrationView(3, 1).status());
    }
}
