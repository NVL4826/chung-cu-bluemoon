import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DonationCampaignPage from '../pages/DonationCampaignPage';
import { donationCampaignService, donationTypeService } from '../services/donation.service';

vi.mock('../services/donation.service', () => ({
  donationCampaignService: {
    listAll: vi.fn(), listActive: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(),
  },
  donationTypeService: { listActive: vi.fn() },
}));

describe('DonationCampaignPage (FE-1, UC037)', () => {
  const types = [
    { id: 3, name: 'Tet gifts', active: true },
    { id: 4, name: 'School books', active: true },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(donationTypeService.listActive).mockResolvedValue(types as never);
    vi.mocked(donationCampaignService.listAll).mockResolvedValue([]);
    vi.mocked(donationCampaignService.create).mockResolvedValue({} as never);
    vi.mocked(donationCampaignService.update).mockResolvedValue({} as never);
  });

  it('sends the selected donation type when creating a campaign', async () => {
    const user = userEvent.setup();
    render(<DonationCampaignPage />);

    await user.type(await screen.findByLabelText('Name'), 'Tet campaign');
    await user.type(screen.getByLabelText('Description'), 'For residents');
    await user.type(screen.getByLabelText('Start date'), '2026-01-01');
    await user.selectOptions(screen.getByLabelText('Donation type'), '4');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(donationCampaignService.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Tet campaign', donationTypeId: 4 }),
    ));
  });

  it('prefills the donation type from the campaign when editing', async () => {
    vi.mocked(donationCampaignService.listAll).mockResolvedValue([
      {
        id: 9, name: 'Old campaign', description: 'Old', startDate: '2026-01-01',
        donationTypeId: 4,
      },
    ] as never);
    const user = userEvent.setup();
    render(<DonationCampaignPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Donation type')).toHaveValue('4');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(donationCampaignService.update).toHaveBeenCalledWith(
      9,
      expect.objectContaining({ donationTypeId: 4 }),
    ));
  });
});
