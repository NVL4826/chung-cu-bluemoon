import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DonationTypePage from '../pages/DonationTypePage';
import { donationTypeService } from '../services/donation.service';

vi.mock('../services/donation.service', () => ({
  donationTypeService: {
    list: vi.fn(), listActive: vi.fn(), getById: vi.fn(), getDetail: vi.fn(),
    create: vi.fn(), update: vi.fn(), stopApplying: vi.fn(),
  },
}));

const donationType = {
  id: 3, name: 'Tet gifts', description: 'Gifts for Tet', active: true, version: 2,
};

describe('DonationTypePage (FE-4, UC029-031)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(donationTypeService.list).mockResolvedValue([donationType] as never);
    vi.mocked(donationTypeService.create).mockResolvedValue({} as never);
    vi.mocked(donationTypeService.update).mockResolvedValue({} as never);
    vi.mocked(donationTypeService.stopApplying).mockResolvedValue({} as never);
    vi.mocked(donationTypeService.getDetail).mockResolvedValue({
      donationType,
      campaigns: [{ id: 9, name: 'Tet 2026', startDate: '2026-01-01', status: 'OPEN' }],
    } as never);
  });

  it('creates a donation type', async () => {
    const user = userEvent.setup();
    render(<DonationTypePage />);

    await screen.findByText('Tet gifts');
    // UX-2: form tạo nằm trong Drawer, mở bằng nút ở PageHeader.
    await user.click(screen.getByRole('button', { name: /New donation type/ }));
    await user.type(await screen.findByLabelText('Name'), 'School books');
    await user.type(screen.getByLabelText('Description'), 'Books for kids');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(donationTypeService.create).toHaveBeenCalledWith({
      name: 'School books', description: 'Books for kids',
    }));
  });

  it('editing sends the donation type version', async () => {
    const user = userEvent.setup();
    render(<DonationTypePage />);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.clear(screen.getByLabelText('Name'));
    await user.type(screen.getByLabelText('Name'), 'Tet gifts 2027');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(donationTypeService.update).toHaveBeenCalledWith(
      3,
      expect.objectContaining({ name: 'Tet gifts 2027', version: 2 }),
    ));
  });

  it('stops applying an active donation type', async () => {
    const user = userEvent.setup();
    render(<DonationTypePage />);

    await user.click(await screen.findByRole('button', { name: 'Stop applying' }));
    await user.click(await screen.findByRole('button', { name: 'Confirm stop applying' }));

    await waitFor(() => expect(donationTypeService.stopApplying).toHaveBeenCalledWith(3));
  });

  it('shows campaigns belonging to the donation type in its detail', async () => {
    const user = userEvent.setup();
    render(<DonationTypePage />);

    await user.click(await screen.findByRole('button', { name: 'Details' }));
    expect(await screen.findByText('Tet 2026')).toBeTruthy();
    expect(donationTypeService.getDetail).toHaveBeenCalledWith(3);
  });
});
