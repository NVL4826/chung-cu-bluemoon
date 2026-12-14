import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ResidentDonationPage from '../pages/ResidentDonationPage';
import { residentDonationService } from '../services/residentDonation.service';

vi.mock('../services/residentDonation.service', () => ({
  residentDonationService: {
    status: vi.fn(),
    register: vi.fn(),
    updateAmount: vi.fn(),
    cancel: vi.fn(),
  },
}));

vi.mock('../services/donation.service', () => ({
  donationCampaignService: {
    listActive: vi.fn().mockResolvedValue([
      { id: 9, name: 'Tet gifts 2026', status: 'OPEN' },
    ]),
  },
}));

const notRegistered = {
  campaignId: 9, campaignName: 'Tet gifts 2026', householdId: 3,
  status: 'NOT_REGISTERED', donationId: null, amount: null,
};

describe('ResidentDonationPage (UC043 resident channel)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(residentDonationService.status).mockResolvedValue(notRegistered as never);
    vi.mocked(residentDonationService.register).mockResolvedValue({
      id: 21, householdId: 3, donationCampaignId: 9, amount: 300000,
      registrationStatus: 'REGISTERED', version: 2,
    } as never);
    vi.mocked(residentDonationService.updateAmount).mockResolvedValue({
      id: 21, householdId: 3, donationCampaignId: 9, amount: 500000,
      registrationStatus: 'REGISTERED', version: 3,
    } as never);
    vi.mocked(residentDonationService.cancel).mockResolvedValue({
      id: 21, householdId: 3, donationCampaignId: 9, amount: 500000,
      registrationStatus: 'CANCELLED', version: 4,
    } as never);
  });

  it('registers with amount confirmation, then edits the amount sending the known version', async () => {
    const user = userEvent.setup();
    vi.mocked(residentDonationService.status).mockReset()
      .mockResolvedValueOnce(notRegistered as never)
      .mockResolvedValue({
        ...notRegistered, status: 'REGISTERED', donationId: 21, amount: 300000,
      } as never);
    render(<ResidentDonationPage />);

    expect((await screen.findAllByText('Tet gifts 2026')).length).toBeGreaterThan(0);
    // UC043: chọn đợt là trạng thái tự hiển thị, không có nút tải thủ công.
    expect(await screen.findByText('Not registered')).toBeTruthy();
    expect(residentDonationService.status).toHaveBeenCalledWith(9);
    expect(screen.queryByRole('button', { name: 'Load registration status' })).toBeNull();

    await user.type(screen.getByLabelText('Your donation amount'), '300000');
    await user.click(screen.getByLabelText(/confirm the amount/));
    await user.click(screen.getByRole('button', { name: 'Register donation' }));
    expect(residentDonationService.register).toHaveBeenCalledWith(9, 300000);

    const amount = screen.getByLabelText('Your donation amount');
    await user.clear(amount);
    await user.type(amount, '500000');
    await user.click(screen.getByLabelText(/confirm the amount/));
    await user.click(screen.getByRole('button', { name: 'Update amount' }));
    expect(residentDonationService.updateAmount).toHaveBeenCalledWith(21, 500000, 2);
  });

  it('cancels an existing registration', async () => {
    vi.mocked(residentDonationService.status).mockResolvedValue({
      ...notRegistered, status: 'REGISTERED', donationId: 21, amount: 300000,
    } as never);
    const user = userEvent.setup();
    render(<ResidentDonationPage />);

    await screen.findAllByText('Tet gifts 2026');
    await screen.findByText(/Registered/);

    await user.click(screen.getByRole('button', { name: 'Cancel registration' }));
    // UX-6: huỷ đăng ký phải xác nhận qua Modal.
    await user.click(await screen.findByRole('button', { name: 'Confirm cancellation' }));
    expect(residentDonationService.cancel).toHaveBeenCalledWith(21);
  });
});
