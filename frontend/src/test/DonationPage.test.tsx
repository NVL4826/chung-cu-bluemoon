import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DonationPage from '../pages/DonationPage';
import { donationCampaignService, donationService } from '../services/donation.service';
import { householdService } from '../services/household.service';
import { paymentService } from '../services/payment.service';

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

vi.mock('../services/payment.service', () => ({
  paymentService: { cancelPayment: vi.fn() },
}));

describe('DonationPage (UC043)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(donationService.listAll).mockResolvedValue([
      {
        id: 41, householdId: 1, householdCode: 'HH01', apartmentNumber: '101',
        donationCampaignId: 7, campaignName: 'Quy tet', amount: 200000,
        registrationStatus: 'REGISTERED', version: 3,
      },
      {
        id: 42, householdId: 1, householdCode: 'HH01', apartmentNumber: '101',
        donationCampaignId: 7, campaignName: 'Quy tet', amount: 150000,
        registrationStatus: 'PAID', paymentRecordId: 301, version: 2,
      },
    ] as never);
    vi.mocked(paymentService.cancelPayment).mockResolvedValue({} as never);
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

  it('no longer offers direct-create or admin registration drawers (UC043/UC044 actors)', async () => {
    render(<DonationPage />);
    expect((await screen.findAllByText(/HH01/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /New donation/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /New registration/ })).toBeNull();
  });

  it('editing a registered amount requires confirmation and locks household/campaign', async () => {
    const user = userEvent.setup();
    render(<DonationPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit registered amount' }));
    const amount = await screen.findByLabelText('Amount');
    await user.clear(amount);
    await user.type(amount, '500000');

    const submit = screen.getByRole('button', { name: 'Save changes' });
    expect(submit).toBeDisabled();
    expect(donationService.update).not.toHaveBeenCalled();

    const confirm = await screen.findByLabelText(/I confirm the donation amount/);
    await user.click(confirm);
    expect(submit).not.toBeDisabled();

    await user.click(submit);
    await waitFor(() => expect(donationService.update).toHaveBeenCalledWith(
      41,
      expect.objectContaining({ householdId: 1, donationCampaignId: 7, amount: 500000 }),
    ));
  });

  it('unchecks confirmation when the amount changes after confirming', async () => {
    const user = userEvent.setup();
    render(<DonationPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit registered amount' }));
    const amount = await screen.findByLabelText('Amount');
    await user.clear(amount);
    await user.type(amount, '100000');
    const confirm = await screen.findByLabelText(/I confirm the donation amount/);
    await user.click(confirm);
    const submit = screen.getByRole('button', { name: 'Save changes' });
    expect(submit).not.toBeDisabled();

    await user.type(amount, '0');
    expect(submit).toBeDisabled();
    expect(donationService.update).not.toHaveBeenCalled();
  });

  it('cancels a wrong cash recording with a required reason (UC044)', async () => {
    const user = userEvent.setup();
    render(<DonationPage />);

    await user.click(await screen.findByRole('button', { name: 'Cancel cash recording' }));
    const reason = await screen.findByLabelText('Cancel reason');
    expect(within(document.body).getAllByRole('button', { name: 'Cancel cash recording' }).some((b) => (b as HTMLButtonElement).disabled)).toBeTruthy();
    await user.type(reason, 'Wrong amount received');
    const dialogs = await screen.findAllByRole('dialog');
    const dialog = dialogs[dialogs.length - 1];
    await user.click(within(dialog).getByRole('button', { name: 'Cancel cash recording' }));

    await waitFor(() => expect(paymentService.cancelPayment).toHaveBeenCalledWith(301, {
      reason: 'Wrong amount received',
    }));
  });

  it('lists registered-unpaid households with filters and records cash payment', async () => {
    const user = userEvent.setup();
    render(<DonationPage />);

    // UX-6: danh sách đã đăng ký chưa trả ở tab riêng.
    await user.click(screen.getByRole('tab', { name: /Registered but unpaid/ }));
    expect((await screen.findAllByText(/HH01/)).length).toBeGreaterThan(0);
    await user.type(await screen.findByLabelText('Apartment number'), '101');

    await waitFor(() => expect(donationService.listRegisteredUnpaid).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ apartmentNumber: '101' }),
    ), { timeout: 3000 });

    await user.click(screen.getByRole('button', { name: 'Record cash payment' }));
    await user.click(await screen.findByRole('button', { name: 'Cash received in full' }));
    await waitFor(() => expect(donationService.pay).toHaveBeenCalledWith(41));
  });

  it('cancels a registration from the registered-unpaid list', async () => {
    const user = userEvent.setup();
    render(<DonationPage />);

    await user.click(screen.getByRole('tab', { name: /Registered but unpaid/ }));
    await screen.findAllByText(/HH01/);
    // Huỷ đăng ký qua Dropdown + Modal confirm.
    await user.click(await screen.findByRole('button', { name: /More actions/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel registration' }));
    await user.click(await screen.findByRole('button', { name: 'Confirm cancellation' }));

    await waitFor(() => expect(donationService.cancelRegistration).toHaveBeenCalledWith(41));
  });
});
