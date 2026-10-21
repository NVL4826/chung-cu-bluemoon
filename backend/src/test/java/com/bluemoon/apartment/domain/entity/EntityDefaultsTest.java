package com.bluemoon.apartment.domain.entity;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class EntityDefaultsTest {
    @Test
    void childCollectionsStartEmptyNotNull() {
        Household household = Household.builder().build();
        assertNotNull(household.getResidents());
        assertTrue(household.getResidents().isEmpty());
        assertNotNull(household.getPopulationChanges());

        assertNotNull(DonationCampaign.builder().build().getDonations());
        assertNotNull(AppUser.builder().build().getRoles());
        assertTrue(AppUser.builder().build().getRoles().isEmpty());
    }
}
