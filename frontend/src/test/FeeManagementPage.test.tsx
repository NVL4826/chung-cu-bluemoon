import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FeeManagementPage from '../pages/FeeManagementPage';
import { feeCollectionService, feeTypeService } from '../services/fee.service';

vi.mock('../services/fee.service', () => ({
  feeTypeService: { listAll: vi.fn(), create: vi.fn(), update: vi.fn(), stopApplying: vi.fn(), remove: vi.fn() },
  feeCollectionService: { list: vi.fn(), statistics: vi.fn() },
}));

describe('FeeManagementPage (FE-2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(feeTypeService.listAll).mockResolvedValue([
      {
        id: 1, name: 'Phi dien tich', description: '', calculationType: 'PER_AREA',
        active: true, version: 6,
      },
    ] as never);
    vi.mocked(feeCollectionService.list).mockResolvedValue({
      content: [{
        id: 11, householdCode: 'HH07', feeTypeName: 'Phi dien tich', yearMonth: '2026-12',
        amount: 100000, isPaid: false,
      }],
      totalElements: 1, totalPages: 1, number: 0, size: 50,
    } as never);
    vi.mocked(feeTypeService.update).mockResolvedValue({} as never);
    vi.mocked(feeTypeService.stopApplying).mockResolvedValue({} as never);
  });

  it('no longer offers manual collection creation or mark-paid', async () => {
    render(<FeeManagementPage />);

    expect(await screen.findByText('HH07')).toBeTruthy();
    expect(screen.queryByText('Create collection')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Create collection' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mark paid' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('stops applying a fee type instead of deleting it', async () => {
    const user = userEvent.setup();
    render(<FeeManagementPage />);

    await user.click(await screen.findByRole('button', { name: 'Stop applying' }));
    // UX-6: dừng áp dụng phải xác nhận qua Modal.
    await user.click(await screen.findByRole('button', { name: 'Confirm stop applying' }));

    await waitFor(() => expect(feeTypeService.stopApplying).toHaveBeenCalledWith(1));
    expect(feeTypeService.remove).not.toHaveBeenCalled();
  });

  it('sends the fee type version when editing', async () => {
    const user = userEvent.setup();
    render(<FeeManagementPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(feeTypeService.update).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ name: 'Phi dien tich', calculationType: 'PER_AREA', version: 6 }),
    ));
  });
});
