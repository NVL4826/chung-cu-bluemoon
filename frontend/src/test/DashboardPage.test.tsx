import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import DashboardPage from '../pages/DashboardPage';
import { householdService, residentService } from '../services/household.service';
import { donationCampaignService } from '../services/donation.service';
import { populationChangeService } from '../services/populationChange.service';
import { feeCollectionService } from '../services/fee.service';

vi.mock('../services/household.service', () => ({
  householdService: { list: vi.fn() },
  residentService: { list: vi.fn() },
}));

vi.mock('../services/donation.service', () => ({
  donationCampaignService: { listActive: vi.fn() },
  donationTypeService: { listActive: vi.fn() },
}));

vi.mock('../services/populationChange.service', () => ({
  populationChangeService: { list: vi.fn(), create: vi.fn() },
}));

vi.mock('../services/fee.service', () => ({
  feeCollectionService: { statistics: vi.fn() },
}));

describe('DashboardPage (FE-1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(householdService.list).mockResolvedValue({ totalElements: 11 } as never);
    vi.mocked(residentService.list).mockResolvedValue({ totalElements: 22 } as never);
    vi.mocked(donationCampaignService.listActive).mockResolvedValue([{ id: 1 }] as never);
    vi.mocked(feeCollectionService.statistics).mockResolvedValue({
      expectedAmount: 100, collectedAmount: 50, collectionRate: 50,
    });
    vi.mocked(populationChangeService.list).mockResolvedValue({
      content: [{ isApproved: false }, { isApproved: true }, { isApproved: false }],
      totalElements: 3, totalPages: 1, number: 0, size: 20,
    } as never);
  });

  it('counts pending population changes via list() instead of the removed pending endpoint', async () => {
    render(<DashboardPage />);

    expect(await screen.findByText('Pending population changes')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(populationChangeService.list).toHaveBeenCalled();
    expect((populationChangeService as unknown as Record<string, unknown>).pending).toBeUndefined();
  });
});
