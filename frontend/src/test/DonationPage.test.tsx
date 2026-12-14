import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DonationPage from '../pages/DonationPage';
import { donationCampaignService, donationService } from '../services/donation.service';
import { householdService } from '../services/household.service';

vi.mock('../services/donation.service', () => ({
  donationService: {
    list: vi.fn(), listAll: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(),
    listByCampaign: vi.fn(), listRegisteredUnpaid: vi.fn(),
    register: vi.fn(), pay: vi.fn(), cancelRegistration: vi.fn(),
  },
  donationCampaignService: { listAll: vi.fn() },
}));

vi.mock('../services/household.service', () => ({
  householdService: { listAll: vi.fn() },
}));

describe('DonationPage (UC043)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(donationService.listAll).mockResolvedValue([] as never);
    vi.mocked(donationService.create).mockResolvedValue({} as never);
    vi.mocked(householdService.listAll).mockResolvedValue([
      { id: 1, householdCode: 'HH01' },
    ] as never);
    vi.mocked(donationCampaignService.listAll).mockResolvedValue([
      { id: 7, name: 'Quy tet', status: 'OPEN' },
    ] as never);
    vi.mocked(donationService.register).mockResolvedValue({} as never);
    vi.mocked(donationService.pay).mockResolvedValue({} as never);
    vi.mocked(donationService.cancelRegistration).mockResolvedValue({} as never);
    vi.mocked(donationService.listRegisteredUnpaid).mockResolvedValue([
      {
        id: 41, householdId: 1, householdCode: 'HH01', apartmentNumber: '101',
        donationCampaignId: 7, campaignName: 'Quy tet', amount: 200000,
        registrationStatus: 'REGISTERED',
      },
    ] as never);
  });

  it('requires confirming the amount before saving (UC043 step 5)', async () => {
    const user = userEvent.setup();
    render(<DonationPage />);

    // UX-6: ghi đóng góp nằm trong Drawer.
    await user.click(await screen.findByRole('button', { name: /New donation/ }));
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

    await user.click(await screen.findByRole('button', { name: /New donation/ }));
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

  it('registers a household into an open campaign (FE-4)', async () => {
    const user = userEvent.setup();
    render(<DonationPage />);

    // UX-6: đăng ký hộ vào đợt nằm trong Drawer riêng.
    await user.click(await screen.findByRole('button', { name: /New registration/ }));
    await user.type(await screen.findByLabelText('Registered amount'), '300000');
    await user.click(screen.getByLabelText(/confirm the registered amount/));
    await user.click(screen.getByRole('button', { name: 'Register household' }));

    await waitFor(() => expect(donationService.register).toHaveBeenCalledWith(7, {
      householdId: 1, amountVnd: 300000,
    }));
  });

  it('lists registered-unpaid households with filters and records cash payment', async () => {
    const user = userEvent.setup();
    render(<DonationPage />);

    // UX-6: danh sách đã đăng ký chưa trả ở tab riêng.
    await user.click(screen.getByRole('tab', { name: /Registered but unpaid/ }));
    await user.type(await screen.findByLabelText('Unpaid apartment number'), '101');
    await user.click(screen.getByRole('button', { name: 'Load registered unpaid' }));

    await waitFor(() => expect(donationService.listRegisteredUnpaid).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ apartmentNumber: '101' }),
    ));
    expect((await screen.findAllByText('HH01')).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Record cash payment' }));
    await waitFor(() => expect(donationService.pay).toHaveBeenCalledWith(41));
  });

  it('cancels a registration from the registered-unpaid list', async () => {
    const user = userEvent.setup();
    render(<DonationPage />);

    await user.click(screen.getByRole('tab', { name: /Registered but unpaid/ }));
    await user.click(await screen.findByRole('button', { name: 'Load registered unpaid' }));
    // UX-6: huỷ đăng ký qua Dropdown + Modal confirm.
    await user.click(await screen.findByRole('button', { name: /More actions/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel registration' }));
    await user.click(await screen.findByRole('button', { name: 'Confirm cancellation' }));

    await waitFor(() => expect(donationService.cancelRegistration).toHaveBeenCalledWith(41));
  });
});
