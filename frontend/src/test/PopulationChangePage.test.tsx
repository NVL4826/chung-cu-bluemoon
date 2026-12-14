import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PopulationChangePage from '../pages/PopulationChangePage';
import { populationChangeService } from '../services/populationChange.service';
import { residentService } from '../services/household.service';

vi.mock('../services/populationChange.service', () => ({
  populationChangeService: { list: vi.fn(), create: vi.fn() },
}));

vi.mock('../services/household.service', () => ({
  residentService: { listAll: vi.fn() },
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
    vi.mocked(residentService.listAll).mockResolvedValue([
      { id: 5, fullName: 'An' },
    ] as never);
  });

  it('shows no approve/reject/pending controls for the removed workflow', async () => {
    render(<PopulationChangePage />);

    expect(await screen.findByText('HH01')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull();
    expect(screen.queryByText('Pending only')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('records a change as effective immediately, not awaiting approval', async () => {
    const user = userEvent.setup();
    render(<PopulationChangePage />);

    await screen.findByText('HH01');
    await user.type(screen.getByLabelText('Start date'), '2026-02-01');
    await user.click(screen.getByRole('button', { name: 'Submit request' }));

    expect(await screen.findByText(/effective immediately/i)).toBeTruthy();
    expect(screen.queryByText(/awaiting approval/i)).toBeNull();
    await waitFor(() => expect(populationChangeService.create).toHaveBeenCalledWith(
      expect.objectContaining({ residentId: 5, changeType: 'MOVE_IN', startDate: '2026-02-01' }),
    ));
  });
});
