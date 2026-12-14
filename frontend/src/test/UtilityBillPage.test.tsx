import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import UtilityBillPage from '../pages/UtilityBillPage';
import { utilityBillService } from '../services/utilityBill.service';

vi.mock('../services/utilityBill.service', () => ({
  utilityBillService: {
    listAll: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), markPaid: vi.fn(),
  },
}));

vi.mock('../services/household.service', () => ({
  householdService: {
    listAll: vi.fn().mockResolvedValue([{ id: 7, householdCode: 'H-07' }]),
  },
}));

describe('UtilityBillPage (UX-2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(utilityBillService.listAll).mockResolvedValue([
      { id: 1, householdId: 7, monthYear: '2026-11', type: 'ELECTRICITY', amount: 120000, isPaid: false },
    ] as never);
  });

  it('lists bills first and opens the create form in a Drawer', async () => {
    const user = userEvent.setup();
    render(<UtilityBillPage />);

    expect(await screen.findByText('2026-11')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /New bill/ }));

    expect(await screen.findByText('Create bill')).toBeTruthy();
    expect(screen.getByLabelText('Month (yyyy-MM)')).toBeTruthy();
    expect(screen.getByLabelText('Amount')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create' })).toBeTruthy();
  });
});
