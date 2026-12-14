import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { pickByLabel } from './selectHelper';
import PopulationChangePage from '../pages/PopulationChangePage';
import { populationChangeService } from '../services/populationChange.service';
import { householdService, residentService } from '../services/household.service';

vi.mock('../services/populationChange.service', () => ({
  populationChangeService: {
    list: vi.fn(), listAll: vi.fn(), create: vi.fn(), getById: vi.fn(),
    listByResident: vi.fn(), listByHousehold: vi.fn(), extendTemporaryResidence: vi.fn(),
  },
}));

vi.mock('../services/household.service', () => ({
  residentService: { listAll: vi.fn(), search: vi.fn() },
  householdService: { listAll: vi.fn() },
}));

describe('PopulationChangePage (FE-1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(populationChangeService.listAll).mockResolvedValue([{
        id: 1, residentId: 5, residentName: 'An', householdId: 2, householdCode: 'HH01',
        changeType: 'MOVE_IN', startDate: '2026-01-01', isApproved: false,
      }] as never);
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
      { id: 2, householdCode: 'HH01', apartmentNumber: '101', headName: 'Head', ownerName: 'Head', status: 'ACTIVE' },
    ] as never);
    vi.mocked(residentService.listAll).mockResolvedValue([
      { id: 5, fullName: 'An', householdId: 2, dateOfBirth: '1990-01-01', residencyStatus: 'PERMANENT', version: 1 },
    ] as never);
    vi.mocked(residentService.search).mockResolvedValue([] as never);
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
    // UX-3: form tạo nằm trong Drawer; ô ngày là DatePicker hiển thị MM/DD/YYYY.
    await user.click(screen.getByRole('button', { name: /New population change/ }));
    await pickByLabel(user, 'Household', 'HH01 · 101 · Head');
    await pickByLabel(user, 'Resident', 'An · Permanent');
    const startInput = await screen.findByLabelText('Start date');
    await user.clear(startInput);
    await user.type(startInput, '02/01/2026{enter}');
    await user.type(screen.getByLabelText('Reason'), 'Moved in for work');
    await user.click(screen.getByRole('button', { name: 'Record change' }));

    expect(await screen.findByText(/Recorded Move in for/)).toBeTruthy();
    expect(screen.queryByText(/awaiting approval/i)).toBeNull();
    await waitFor(() => expect(populationChangeService.create).toHaveBeenCalledWith(
      expect.objectContaining({ residentId: 5, householdId: 2, changeType: 'MOVE_IN', startDate: '2026-02-01', reason: 'Moved in for work' }),
    ));
  });

  it('extends an open temporary residence with the new end date and resident version', async () => {
    vi.mocked(populationChangeService.listAll).mockResolvedValue([{
        id: 2, residentId: 5, residentName: 'An', householdId: 2, householdCode: 'HH01',
        changeType: 'TEMPORARY_RESIDENCE', startDate: '2026-01-01', expectedEndDate: '2026-12-20',
        isApproved: true,
      }] as never);
    vi.mocked(residentService.listAll).mockResolvedValue([
      { id: 5, fullName: 'An', householdId: 2, version: 3, isOwner: false, dateOfBirth: '1990-01-01', residencyStatus: 'PERMANENT' },
    ] as never);
    const user = userEvent.setup();
    render(<PopulationChangePage />);

    await user.click(await screen.findByRole('button', { name: 'Extend stay' }));
    // Không Enter ở đây: Enter trong DatePicker sẽ submit form Modal ngay trong jsdom;
    // blur tường minh để picker chốt giá trị rồi mới bấm nút submit.
    const newEndDate = await screen.findByLabelText('New end date');
    await user.type(newEndDate, '06/01/2027');
    fireEvent.blur(newEndDate);
    await user.click(screen.getByRole('button', { name: 'Confirm extension' }));

    await waitFor(() => expect(populationChangeService.extendTemporaryResidence).toHaveBeenCalledWith({
      residentId: 5, householdId: 2, newEndDate: '2027-06-01', version: 3,
    }));
  });

  it('requires a new head or household end when recording death of the head', async () => {
    vi.mocked(residentService.listAll).mockResolvedValue([
      {
        id: 5, fullName: 'Head', householdId: 2, isOwner: true, version: 1,
        residencyStatus: 'PERMANENT', dateOfBirth: '1990-01-01', apartmentNumber: '101',
      },
      {
        id: 6, fullName: 'Spouse', householdId: 2, isOwner: false, version: 1,
        residencyStatus: 'PERMANENT', dateOfBirth: '1992-01-01', apartmentNumber: '101',
      },
    ] as never);
    const user = userEvent.setup();
    render(<PopulationChangePage />);

    await screen.findAllByText('HH01');
    await user.click(screen.getByRole('button', { name: /New population change/ }));
    await pickByLabel(user, 'Household', 'HH01 · 101 · Head');
    await pickByLabel(user, 'Resident', 'Head · 101 · Permanent · (current head)');
    await pickByLabel(user, 'Type', 'Death');
    expect(await screen.findByLabelText('New head of household')).toBeTruthy();
    const startInput2 = await screen.findByLabelText('Start date');
    await user.clear(startInput2);
    await user.type(startInput2, '02/01/2026{enter}');
    await user.type(screen.getByLabelText('Reason'), 'Head passed away');
    await user.click(screen.getByRole('button', { name: 'Record change' }));

    expect(await screen.findByText(/Choose a new head or end the household/)).toBeTruthy();
    expect(populationChangeService.create).not.toHaveBeenCalled();

    await pickByLabel(user, 'New head of household', 'Spouse · 1992 · Permanent');
    await user.click(screen.getByRole('button', { name: 'Record change' }));
    await waitFor(() => expect(populationChangeService.create).toHaveBeenCalledWith(
      expect.objectContaining({ residentId: 5, changeType: 'DEATH', newHeadResidentId: 6, version: 1 }),
    ));
  });

  it('filters changes by resident and shows a change detail', async () => {
    const user = userEvent.setup();
    render(<PopulationChangePage />);

    await screen.findAllByText('HH01');
    await pickByLabel(user, 'Filter by resident', 'An');
    await waitFor(() => expect(populationChangeService.listByResident).toHaveBeenCalledWith(5));

    await user.click(screen.getByRole('button', { name: 'View' }));
    expect(await screen.findByText(/Old Town/)).toBeTruthy();
    expect(populationChangeService.getById).toHaveBeenCalledWith(1);
  });
});
