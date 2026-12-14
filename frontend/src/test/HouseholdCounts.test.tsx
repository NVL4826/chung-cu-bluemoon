import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HouseholdPaymentStatusPage from '../pages/HouseholdPaymentStatusPage';
import { feeBatchService, householdPaymentStatusService } from '../services/paymentStatus.service';

vi.mock('../services/paymentStatus.service', () => ({
  feeBatchService: { list: vi.fn() },
  householdPaymentStatusService: { list: vi.fn(), detail: vi.fn(), householdCounts: vi.fn() },
}));

describe('HouseholdPaymentStatusPage overdue cutoff (UC059)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(feeBatchService.list).mockResolvedValue([
      { id: 1, name: 'Dot 12/2026', period: '2026-12', status: 'ISSUED' },
    ] as never);
    vi.mocked(householdPaymentStatusService.list).mockResolvedValue({
      viewedAt: '2026-12-14 09:30', feeBatchId: 1, feeBatchName: 'Dot 12/2026', rows: [],
    } as never);
    vi.mocked(householdPaymentStatusService.householdCounts).mockResolvedValue({
      viewedAt: '2026-12-14 09:30', feeBatchId: 1, feeBatchName: 'Dot 12/2026',
      cutoffDate: '2026-12-14', totalHouseholds: 3, paidAll: 1, unpaidAll: 2,
      unpaidOverdue: 1, unpaidNotOverdue: 1,
    } as never);
  });

  it('blocks overdue scope without a cutoff date and does not call the API', async () => {
    const user = userEvent.setup();
    render(<HouseholdPaymentStatusPage />);

    // UX-5 (Mẫu D): đếm hộ theo ngày chốt ở tab Household counts.
    await user.click(screen.getByRole('tab', { name: /Household counts/ }));
    const overdueToggle = await screen.findByLabelText(/Judge overdue as at cutoff date/);
    await user.click(overdueToggle);
    await user.click(screen.getByRole('button', { name: 'Load household counts' }));

    expect(await screen.findByText('Cutoff date is required for the overdue scope')).toBeTruthy();
    expect(householdPaymentStatusService.householdCounts).not.toHaveBeenCalled();
  });

  it('loads household counts when a cutoff date is provided', async () => {
    const user = userEvent.setup();
    render(<HouseholdPaymentStatusPage />);

    await user.click(screen.getByRole('tab', { name: /Household counts/ }));
    const cutoff = await screen.findByLabelText(/Cutoff date/);
    // Ô ngày chốt là DatePicker hiển thị MM/DD/YYYY.
    await user.type(cutoff, '12/14/2026{enter}');
    await user.click(screen.getByRole('button', { name: 'Load household counts' }));

    expect(await screen.findByText(/unpaid overdue 1/)).toBeTruthy();
    expect(householdPaymentStatusService.householdCounts).toHaveBeenCalledWith(1, '2026-12-14');
  });
});
