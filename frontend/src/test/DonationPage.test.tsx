import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DonationPage from '../pages/DonationPage';
import { donationCampaignService, donationService } from '../services/donation.service';
import { householdService } from '../services/household.service';

vi.mock('../services/donation.service', () => ({
  donationService: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
  donationCampaignService: { listAll: vi.fn() },
}));

vi.mock('../services/household.service', () => ({
  householdService: { listAll: vi.fn() },
}));

describe('DonationPage (UC043)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(donationService.list).mockResolvedValue({ content: [], totalElements: 0 } as never);
    vi.mocked(donationService.create).mockResolvedValue({} as never);
    vi.mocked(householdService.listAll).mockResolvedValue([
      { id: 1, householdCode: 'HH01' },
    ] as never);
    vi.mocked(donationCampaignService.listAll).mockResolvedValue([
      { id: 7, name: 'Quy tet' },
    ] as never);
  });

  it('requires confirming the amount before saving (UC043 step 5)', async () => {
    const user = userEvent.setup();
    render(<DonationPage />);

    const amount = await screen.findByLabelText('Amount');
    await user.type(amount, '500000');

    const submit = screen.getByRole('button', { name: 'Create' });
    expect(submit).toBeDisabled();
    expect(donationService.create).not.toHaveBeenCalled();

    const confirm = await screen.findByLabelText(/I confirm the donation amount/);
    await user.click(confirm);
    expect(submit).not.toBeDisabled();

    await user.click(submit);
    expect(donationService.create).toHaveBeenCalledWith(
      expect.objectContaining({ householdId: 1, donationCampaignId: 7, amount: 500000 }),
    );
  });

  it('unchecks confirmation when the amount changes after confirming', async () => {
    const user = userEvent.setup();
    render(<DonationPage />);

    const amount = await screen.findByLabelText('Amount');
    await user.type(amount, '100000');
    const confirm = await screen.findByLabelText(/I confirm the donation amount/);
    await user.click(confirm);
    const submit = screen.getByRole('button', { name: 'Create' });
    expect(submit).not.toBeDisabled();

    await user.type(amount, '0');
    expect(submit).toBeDisabled();
    expect(donationService.create).not.toHaveBeenCalled();
  });
});
