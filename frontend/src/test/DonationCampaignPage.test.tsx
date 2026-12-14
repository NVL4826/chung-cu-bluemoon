import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { pickByLabel } from './selectHelper';
import DonationCampaignPage from '../pages/DonationCampaignPage';
import { donationCampaignService, donationService, donationTypeService } from '../services/donation.service';

vi.mock('../services/donation.service', () => ({
  donationCampaignService: {
    listAll: vi.fn(), listActive: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(),
    open: vi.fn(), close: vi.fn(), cancelDraft: vi.fn(),
  },
  donationTypeService: { listActive: vi.fn() },
  donationService: { listAll: vi.fn() },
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
    vi.mocked(donationService.listAll).mockResolvedValue([] as never);
    vi.mocked(donationCampaignService.create).mockResolvedValue({} as never);
    vi.mocked(donationCampaignService.update).mockResolvedValue({} as never);
    vi.mocked(donationCampaignService.open).mockResolvedValue({} as never);
    vi.mocked(donationCampaignService.close).mockResolvedValue({} as never);
    vi.mocked(donationCampaignService.cancelDraft).mockResolvedValue({} as never);
  });

  it('sends the selected donation type when creating a campaign', async () => {
    const user = userEvent.setup();
    render(<DonationCampaignPage />);

    // UX-6: form tạo chiến dịch nằm trong Drawer; Start date là DatePicker hiển thị MM/DD/YYYY.
    await user.click(await screen.findByRole('button', { name: /New campaign/ }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(await dialog.findByLabelText('Name'), 'Tet campaign');
    await user.type(dialog.getByLabelText('Description'), 'For residents');
    await user.type(await dialog.findByLabelText('Start date'), '01/01/2026{enter}');
    const endInput = await dialog.findByLabelText('End date');
    await user.type(endInput, '02/01/2026{enter}');
    await pickByLabel(user, 'Donation type', 'School books', dialog);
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
    // AntD Select hiển thị label của option đã chọn (combobox input không chứa value)
    expect(within(await screen.findByRole('dialog')).getByLabelText('Donation type').closest('.ant-select')?.textContent).toContain('School books');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(donationCampaignService.update).toHaveBeenCalledWith(
      9,
      expect.objectContaining({ donationTypeId: 4 }),
    ));
  });

  it('opens a draft campaign and shows its donation type and status', async () => {
    vi.mocked(donationCampaignService.listAll).mockResolvedValue([
      {
        id: 9, name: 'Draft campaign', description: 'Old', startDate: '2026-01-01',
        donationTypeId: 4, donationTypeName: 'School books', status: 'DRAFT', version: 1,
      },
    ] as never);
    const user = userEvent.setup();
    render(<DonationCampaignPage />);

    expect((await screen.findAllByText('School books')).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Open campaign' }));

    await waitFor(() => expect(donationCampaignService.open).toHaveBeenCalledWith(9));
  });

  it('closes an open campaign and labels time-closed campaigns', async () => {
    vi.mocked(donationCampaignService.listAll).mockResolvedValue([
      {
        id: 9, name: 'Open campaign', description: 'Old', startDate: '2026-01-01',
        donationTypeId: 4, donationTypeName: 'School books', status: 'OPEN',
        closedByTime: true, displayStatus: 'CLOSED', version: 1,
      },
    ] as never);
    const user = userEvent.setup();
    render(<DonationCampaignPage />);

    expect(await screen.findByText(/Closed \(time ended\)/)).toBeTruthy();
    // UX-6: Close campaign nằm trong Dropdown + Modal confirm.
    await user.click(await screen.findByRole('button', { name: /More actions/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Close campaign' }));
    await user.click(await screen.findByRole('button', { name: 'Confirm close' }));
    await waitFor(() => expect(donationCampaignService.close).toHaveBeenCalledWith(9));
  });

  it('cancels a draft campaign and sends version when editing', async () => {
    vi.mocked(donationCampaignService.listAll).mockResolvedValue([
      {
        id: 9, name: 'Draft campaign', description: 'Old', startDate: '2026-01-01',
        donationTypeId: 4, status: 'DRAFT', version: 5,
      },
    ] as never);
    const user = userEvent.setup();
    render(<DonationCampaignPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(donationCampaignService.update).toHaveBeenCalledWith(
      9,
      expect.objectContaining({ donationTypeId: 4, version: 5 }),
    ));

    await user.click(await screen.findByRole('button', { name: /More actions/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel draft' }));
    await user.click(await screen.findByRole('button', { name: 'Confirm cancellation' }));
    await waitFor(() => expect(donationCampaignService.cancelDraft).toHaveBeenCalledWith(9));
  });
});
