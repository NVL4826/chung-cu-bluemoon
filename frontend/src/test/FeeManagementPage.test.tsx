import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FeeManagementPage from '../pages/FeeManagementPage';
import { feeCollectionService, feeTypeService } from '../services/fee.service';
import { feeBatchService } from '../services/feeBatch.service';
import { pickByLabel } from './selectHelper';

vi.mock('../services/fee.service', () => ({
  feeTypeService: { listAll: vi.fn(), getDetail: vi.fn(), create: vi.fn(), update: vi.fn(), stopApplying: vi.fn(), remove: vi.fn() },
  feeCollectionService: { list: vi.fn(), statistics: vi.fn(), listHouseholdsInBatch: vi.fn(), listByBatchHousehold: vi.fn() },
}));

vi.mock('../services/feeBatch.service', () => ({
  feeBatchService: { list: vi.fn() },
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
    vi.mocked(feeBatchService.list).mockResolvedValue([
      { id: 3, name: 'Dot 12/2026', period: '2026-12', status: 'ISSUED' },
    ] as never);
    vi.mocked(feeTypeService.getDetail).mockResolvedValue({
      feeType: { id: 1, name: 'Phi dien tich', calculationType: 'PER_AREA', active: true },
      batches: [],
    } as never);
    vi.mocked(feeCollectionService.listHouseholdsInBatch).mockResolvedValue([
      { householdId: 7, snapshotApartmentNumber: '101', snapshotHeadName: 'Nguyen Van A', itemCount: 1, totalDueVnd: 100000 },
    ] as never);
    vi.mocked(feeCollectionService.listByBatchHousehold).mockResolvedValue({
      feeBatchId: 3, householdId: 7,
      items: [{
        id: 11, householdCode: 'HH07', feeTypeName: 'Phi dien tich', yearMonth: '2026-12',
        amount: 100000, isPaid: false, dueDate: '2026-12-20', basisDescription: '80 m² × 1.250 ₫/m²/kỳ = 100.000 ₫',
      }],
      totalDueInBatchVnd: 100000,
    } as never);
    vi.mocked(feeTypeService.update).mockResolvedValue({} as never);
    vi.mocked(feeTypeService.stopApplying).mockResolvedValue({} as never);
  });

  it('no longer offers manual collection creation or mark-paid', async () => {
    const user = userEvent.setup();
    render(<FeeManagementPage />);

    expect(await screen.findByText('Phi dien tich')).toBeTruthy();
    expect(screen.queryByText('Create collection')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Create collection' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mark paid' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();

    // UC035: tra cứu khoản thu theo đợt + hộ.
    await pickByLabel(user, 'Select an issued/closed batch', 'Dot 12/2026 · 12/2026 · Issued');
    await pickByLabel(user, 'Select a household in this batch', '101 · Nguyen Van A');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect((await screen.findAllByText(/100\.000/)).length).toBeGreaterThan(0);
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
