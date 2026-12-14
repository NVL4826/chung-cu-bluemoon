import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { pickByLabel } from './selectHelper';
import FeeBatchPage from '../pages/FeeBatchPage';
import { feeBatchService } from '../services/feeBatch.service';
import { feeTypeService } from '../services/fee.service';
import { householdService } from '../services/household.service';

vi.mock('../services/feeBatch.service', () => ({
  feeBatchService: {
    list: vi.fn(), getById: vi.fn(), createDraft: vi.fn(), updateDraft: vi.fn(),
    preview: vi.fn(), issue: vi.fn(), close: vi.fn(), cancelDraft: vi.fn(), replace: vi.fn(),
  },
}));

vi.mock('../services/fee.service', () => ({
  feeTypeService: { listAll: vi.fn() },
}));

vi.mock('../services/household.service', () => ({
  householdService: { listAll: vi.fn() },
}));

const draft = {
  id: 3, name: 'Dot 12/2026', description: '', period: '2026-12', dueDate: '2026-12-20',
  status: 'DRAFT', version: 2, totalsAvailable: false,
  types: [{
    id: 31, feeTypeId: 2, feeTypeName: 'Phi xe', calculationType: 'PER_VEHICLE',
    motorbikePriceVnd: 80000, carPriceVnd: 200000, onBehalfAmounts: [],
  }],
};

describe('FeeBatchPage (FE-2, UC033/034)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(feeTypeService.listAll).mockResolvedValue([
      { id: 1, name: 'Phi dien tich', calculationType: 'PER_AREA', active: true },
      { id: 2, name: 'Phi xe', calculationType: 'PER_VEHICLE', active: true },
      { id: 4, name: 'Thu ho', calculationType: 'COLLECTION_ON_BEHALF', active: true },
    ] as never);
    vi.mocked(householdService.listAll).mockResolvedValue([
      { id: 7, householdCode: 'HH07', apartmentNumber: '101' },
    ] as never);
    vi.mocked(feeBatchService.list).mockResolvedValue([draft] as never);
    vi.mocked(feeBatchService.createDraft).mockResolvedValue({} as never);
    vi.mocked(feeBatchService.updateDraft).mockResolvedValue({} as never);
    vi.mocked(feeBatchService.issue).mockResolvedValue({} as never);
    vi.mocked(feeBatchService.close).mockResolvedValue({} as never);
    vi.mocked(feeBatchService.replace).mockResolvedValue({} as never);
    vi.mocked(feeBatchService.cancelDraft).mockResolvedValue({} as never);
    vi.mocked(feeBatchService.preview).mockResolvedValue({
      feeBatchId: 3,
      rows: [{
        householdId: 7, householdCode: 'HH07', apartmentNumber: '101', feeTypeId: 2,
        feeTypeName: 'Phi xe', amountVnd: 80000, basis: '29A-11111 (xe máy) 80.000 ₫ = 80.000 ₫',
      }],
      conflicts: ['Hộ HH09 đã có Khoản thu loại Phi xe trong kỳ 2026-12'],
      totalAmountVnd: 80000,
      householdCount: 1,
      skipped: [{
        householdId: 8, householdCode: 'HH08', apartmentNumber: '102', feeTypeId: 2,
        feeTypeName: 'Phi xe', reason: 'Hộ không có phương tiện đang gửi',
      }],
    });
  });

  it('creates a draft with PER_AREA unit price config', async () => {
    const user = userEvent.setup();
    render(<FeeBatchPage />);

    await screen.findByText('Dot 12/2026');
    // UX-4: form tạo đợt nằm trong Drawer; Period/Due date là DatePicker theo locale EN.
    await user.click(screen.getByRole('button', { name: /New fee batch/ }));
    await user.type(await screen.findByLabelText('Name'), 'Dot 01/2027');
    await user.type(await screen.findByLabelText('Period (MM/YYYY)'), '01/2027{enter}');
    await user.type(await screen.findByLabelText('Due date'), '01/20/2027{enter}');
    await pickByLabel(user, 'Fee type', 'Phi dien tich');
    await user.type(screen.getByLabelText('Unit price (VND/m²/period)'), '5000');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(feeBatchService.createDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Dot 01/2027',
        period: '2027-01',
        dueDate: '2027-01-20',
        types: [expect.objectContaining({ feeTypeId: 1, unitPriceVnd: 5000 })],
      }),
    ));
  });

  it('shows preview rows, conflicts and skipped items with reasons', async () => {
    const user = userEvent.setup();
    render(<FeeBatchPage />);

    await user.click(await screen.findByRole('button', { name: /Preview & issue/ }));

    // Chi tiết đợt xem theo Tabs: mục bị bỏ qua ở tab Skipped.
    await user.click(await screen.findByRole('tab', { name: /Skipped/ }));
    expect(await screen.findByText('Hộ không có phương tiện đang gửi')).toBeTruthy();
    expect(screen.getByText(/đã có Khoản thu loại Phi xe/)).toBeTruthy();
    expect(screen.getByText(/29A-11111/)).toBeTruthy();
    expect(screen.getByText(/HH08/)).toBeTruthy();
  });

  it('editing a draft sends its version and per-vehicle prices', async () => {
    const user = userEvent.setup();
    render(<FeeBatchPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(await screen.findByLabelText('Motorbike price (VND)')).toHaveValue(80000);
    await user.clear(screen.getByLabelText('Name'));
    await user.type(screen.getByLabelText('Name'), 'Dot 12/2026 sua');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(feeBatchService.updateDraft).toHaveBeenCalledWith(
      3,
      expect.objectContaining({
        version: 2,
        types: [expect.objectContaining({ feeTypeId: 2, motorbikePriceVnd: 80000, carPriceVnd: 200000 })],
      }),
    ));
  });

  it('creates a COLLECTION_ON_BEHALF draft with per-household amounts', async () => {
    const user = userEvent.setup();
    render(<FeeBatchPage />);

    await screen.findByText('Dot 12/2026');
    await user.click(screen.getByRole('button', { name: /New fee batch/ }));
    await user.type(await screen.findByLabelText('Name'), 'Dot thu ho');
    await user.type(await screen.findByLabelText('Period (MM/YYYY)'), '02/2027{enter}');
    await pickByLabel(user, 'Fee type', 'Thu ho');
    await user.type(await screen.findByLabelText(/Amount \(VND\) — HH07/), '300000');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(feeBatchService.createDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        period: '2027-02',
        types: [{
          feeTypeId: 4,
          onBehalfAmounts: [{ householdId: 7, amountVnd: 300000 }],
        }],
      }),
    ));
  });

  it('offers close/replace for issued batches and cancel-draft for drafts', async () => {
    vi.mocked(feeBatchService.list).mockResolvedValue([
      { ...draft, status: 'ISSUED', totalsAvailable: true, totalAmount: 80000 },
    ] as never);
    const user = userEvent.setup();
    render(<FeeBatchPage />);

    await user.click(await screen.findByRole('button', { name: 'Close' }));
    // UX-4: đóng đợt phải xác nhận qua Modal trước khi gọi API.
    await user.click(await screen.findByRole('button', { name: 'Confirm close' }));
    await waitFor(() => expect(feeBatchService.close).toHaveBeenCalledWith(3));

    await user.click(await screen.findByRole('button', { name: /More actions/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Create replacement batch' }));
    expect(await screen.findByText(/linked to this batch/)).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: /Create replacement batch/ }));
    await waitFor(() => expect(feeBatchService.replace).toHaveBeenCalledWith(3));
  });

  it('issues a draft batch after preview confirmation', async () => {
    vi.mocked(feeBatchService.preview).mockResolvedValue({
      feeBatchId: 3,
      rows: [{ householdId: 7, householdCode: 'HH07', apartmentNumber: '101', feeTypeId: 2, feeTypeName: 'Phi xe', amountVnd: 80000, basis: '29A-11111 (xe máy) 80.000 ₫ = 80.000 ₫' }],
      conflicts: [],
      totalAmountVnd: 80000,
      householdCount: 1,
      skipped: [],
    });
    const user = userEvent.setup();
    render(<FeeBatchPage />);

    await user.click(await screen.findByRole('button', { name: /Preview & issue/ }));
    await user.click(await screen.findByRole('button', { name: 'Issue this batch' }));
    await user.click(await screen.findByRole('button', { name: 'Confirm issue' }));

    await waitFor(() => expect(feeBatchService.issue).toHaveBeenCalledWith(3));
  });
});
