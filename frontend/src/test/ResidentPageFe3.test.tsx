import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ResidentPage from '../pages/ResidentPage';
import { householdService, residentService } from '../services/household.service';

vi.mock('../services/household.service', () => ({
  householdService: { listAll: vi.fn() },
  residentService: {
    list: vi.fn(), listAll: vi.fn(), getById: vi.fn(), getDetail: vi.fn(),
    create: vi.fn(), update: vi.fn(), remove: vi.fn(), search: vi.fn(),
  },
}));

const resident = {
  id: 9, householdId: 3, householdCode: 'HH03', fullName: 'Nguyen Van A',
  dateOfBirth: '1990-01-01', gender: 'MALE', relationshipWithOwner: 'OWNER', isOwner: true,
  phoneNumber: '0901234567', apartmentNumber: '101', residencyStatus: 'PERMANENT',
  householdRole: 'Head of household', version: 4,
};

describe('ResidentPage (FE-3, UC001/002)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(residentService.list).mockResolvedValue({
      content: [resident], totalElements: 1, totalPages: 1, number: 0, size: 20,
    } as never);
    vi.mocked(householdService.listAll).mockResolvedValue([
      { id: 3, householdCode: 'HH03' },
    ] as never);
    vi.mocked(residentService.update).mockResolvedValue({} as never);
    vi.mocked(residentService.getDetail).mockResolvedValue({
      resident,
      householdId: 3, householdCode: 'HH03', apartmentNumber: '101',
      householdStatus: 'ACTIVE', householdIsCurrent: true,
      headName: 'Nguyen Van A', householdRole: 'Head of household',
      history: {
        content: [{
          id: 1, residentId: 9, changeType: 'MOVE_IN', startDate: '2026-01-01',
          reason: 'Moved in', isApproved: true,
        }],
        totalElements: 1, totalPages: 1, number: 0, size: 20,
      },
    } as never);
  });

  it('filters by apartment, scope and residency status through list params', async () => {
    const user = userEvent.setup();
    render(<ResidentPage />);

    await screen.findByText('Nguyen Van A');
    await user.type(screen.getByPlaceholderText(/Apartment number/), '101');
    await user.selectOptions(screen.getByLabelText('Residency scope'), 'ENDED');
    await user.selectOptions(screen.getByLabelText('Residency status'), 'ENDED');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => expect(residentService.list).toHaveBeenCalledWith(
      0, 20,
      expect.objectContaining({ apartmentNumber: '101', scope: 'ENDED', residencyStatus: 'ENDED' }),
    ));
  });

  it('shows resident detail with household block and population history', async () => {
    const user = userEvent.setup();
    render(<ResidentPage />);

    await user.click(await screen.findByRole('button', { name: 'Details' }));
    expect(await screen.findByText(/Moved in/)).toBeTruthy();
    expect(screen.getByText(/MOVE_IN/)).toBeTruthy();
    expect(residentService.getDetail).toHaveBeenCalledWith(9, 0, 20);
  });

  it('sends version and contact fields when editing a resident', async () => {
    const user = userEvent.setup();
    render(<ResidentPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const phone = await screen.findByLabelText('Phone number');
    await user.clear(phone);
    await user.type(phone, '0909999999');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(residentService.update).toHaveBeenCalledWith(
      9,
      expect.objectContaining({ phoneNumber: '0909999999', version: 4 }),
    ));
  });
});
