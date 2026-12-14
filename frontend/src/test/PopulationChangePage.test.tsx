import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PopulationChangePage from '../pages/PopulationChangePage';
import { populationChangeService } from '../services/populationChange.service';
import { householdService, residentService } from '../services/household.service';

vi.mock('../services/populationChange.service', () => ({
  populationChangeService: {
    list: vi.fn(), create: vi.fn(), getById: vi.fn(),
    listByResident: vi.fn(), listByHousehold: vi.fn(), extendTemporaryResidence: vi.fn(),
  },
}));

vi.mock('../services/household.service', () => ({
  residentService: { listAll: vi.fn() },
  householdService: { listAll: vi.fn() },
}));

describe('PopulationChangePage (FE-1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(populationChangeService.list).mockResolvedValue({
      content: [{
        id: 1, residentId: 5, residentName: 'An', householdId: 2, householdCode: 'HH01',
        changeType: 'MOVE_IN', startDate: '2026-01-01', isApproved: false,
      }],
      totalElements: 1, totalPages: 1, number: 0, size: 100,
    } as never);
    vi.mocked(populationChangeService.create).mockResolvedValue({} as never);
    vi.mocked(populationChangeService.getById).mockResolvedValue({
      id: 1, residentId: 5, residentName: 'An', householdId: 2, householdCode: 'HH01',
      changeType: 'MOVE_IN', startDate: '2026-01-01', destinationAddress: 'Old Town',
      apartmentNumber: '101', createdBy: 'admin', isApproved: true,
    } as never);
    vi.mocked(populationChangeService.listByResident).mockResolvedValue([{
      id: 1, residentId: 5, residentName: 'An', householdId: 2, householdCode: 'HH01',
      changeType: 'MOVE_IN', startDate: '2026-01-01', isApproved: true,
    }] as never);
    vi.mocked(populationChangeService.listByHousehold).mockResolvedValue([] as never);
    vi.mocked(populationChangeService.extendTemporaryResidence).mockResolvedValue({} as never);
    vi.mocked(householdService.listAll).mockResolvedValue([
      { id: 2, householdCode: 'HH01' },
    ] as never);
    vi.mocked(residentService.listAll).mockResolvedValue([
      { id: 5, fullName: 'An' },
    ] as never);
  });

  it('shows no approve/reject/pending controls for the removed workflow', async () => {
    render(<PopulationChangePage />);

    expect((await screen.findAllByText('HH01')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull();
    expect(screen.queryByText('Pending only')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('records a change as effective immediately, not awaiting approval', async () => {
    const user = userEvent.setup();
    render(<PopulationChangePage />);

    await screen.findAllByText('HH01');
    await user.type(screen.getByLabelText('Start date'), '2026-02-01');
    await user.click(screen.getByRole('button', { name: 'Submit request' }));

    expect(await screen.findByText(/effective immediately/i)).toBeTruthy();
    expect(screen.queryByText(/awaiting approval/i)).toBeNull();
    await waitFor(() => expect(populationChangeService.create).toHaveBeenCalledWith(
      expect.objectContaining({ residentId: 5, changeType: 'MOVE_IN', startDate: '2026-02-01' }),
    ));
  });

  it('extends an open temporary residence with the new end date and resident version', async () => {
    vi.mocked(populationChangeService.list).mockResolvedValue({
      content: [{
        id: 2, residentId: 5, residentName: 'An', householdId: 2, householdCode: 'HH01',
        changeType: 'TEMPORARY_RESIDENCE', startDate: '2026-01-01', expectedEndDate: '2026-12-20',
        isApproved: true,
      }],
      totalElements: 1, totalPages: 1, number: 0, size: 100,
    } as never);
    vi.mocked(residentService.listAll).mockResolvedValue([
      { id: 5, fullName: 'An', householdId: 2, version: 3, isOwner: false },
    ] as never);
    const user = userEvent.setup();
    render(<PopulationChangePage />);

    await user.click(await screen.findByRole('button', { name: 'Extend stay' }));
    await user.type(screen.getByLabelText('New end date'), '2027-06-01');
    await user.click(screen.getByRole('button', { name: 'Confirm extension' }));

    await waitFor(() => expect(populationChangeService.extendTemporaryResidence).toHaveBeenCalledWith({
      residentId: 5, householdId: 2, newEndDate: '2027-06-01', version: 3,
    }));
  });

  it('requires a new head or household end when recording death of the head', async () => {
    vi.mocked(residentService.listAll).mockResolvedValue([
      {
        id: 5, fullName: 'Head', householdId: 2, isOwner: true, version: 1,
        residencyStatus: 'PERMANENT',
      },
      {
        id: 6, fullName: 'Spouse', householdId: 2, isOwner: false, version: 1,
        residencyStatus: 'PERMANENT',
      },
    ] as never);
    const user = userEvent.setup();
    render(<PopulationChangePage />);

    await screen.findAllByText('HH01');
    await user.selectOptions(screen.getByLabelText('Type'), 'DEATH');
    expect(await screen.findByLabelText('New head of household')).toBeTruthy();
    await user.type(screen.getByLabelText('Start date'), '2026-02-01');
    await user.click(screen.getByRole('button', { name: 'Submit request' }));

    expect(await screen.findByText(/Choose a new head or end the household/)).toBeTruthy();
    expect(populationChangeService.create).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText('New head of household'), '6');
    await user.click(screen.getByRole('button', { name: 'Submit request' }));
    await waitFor(() => expect(populationChangeService.create).toHaveBeenCalledWith(
      expect.objectContaining({ residentId: 5, changeType: 'DEATH', newHeadResidentId: 6, version: 1 }),
    ));
  });

  it('filters changes by resident and shows a change detail', async () => {
    const user = userEvent.setup();
    render(<PopulationChangePage />);

    await screen.findAllByText('HH01');
    await user.selectOptions(screen.getByLabelText('Filter by resident'), '5');
    await waitFor(() => expect(populationChangeService.listByResident).toHaveBeenCalledWith(5));

    await user.click(screen.getByRole('button', { name: 'View' }));
    expect(await screen.findByText(/Old Town/)).toBeTruthy();
    expect(populationChangeService.getById).toHaveBeenCalledWith(1);
  });
});
