import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HouseholdPaymentStatusPage from '../pages/HouseholdPaymentStatusPage';
import { feeBatchService, householdPaymentStatusService } from '../services/paymentStatus.service';

vi.mock('../services/paymentStatus.service', () => ({
  feeBatchService: { list: vi.fn() },
  householdPaymentStatusService: { list: vi.fn(), detail: vi.fn() },
}));

describe('HouseholdPaymentStatusPage (UC045)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(feeBatchService.list).mockResolvedValue([
      { id: 1, name: 'Dot 12/2026', period: '2026-12', status: 'ISSUED' },
    ]);
    vi.mocked(householdPaymentStatusService.list).mockResolvedValue({
      viewedAt: '2026-12-14 09:30',
      feeBatchId: 1,
      feeBatchName: 'Dot 12/2026',
      rows: [
        {
          householdId: 1, apartmentNumber: '101', headName: 'Nguyen Van A',
          requiredVnd: 150000, paidVnd: 100000, outstandingVnd: 50000,
          status: 'PARTIALLY_PAID', invoiceStatus: 'PARTIALLY_PAID',
        },
        {
          householdId: 2, apartmentNumber: '102', headName: 'Tran Thi B',
          requiredVnd: 200000, paidVnd: 0, outstandingVnd: 200000,
          status: 'NOT_PAID', invoiceStatus: 'NOT_CREATED',
        },
      ],
    });
    vi.mocked(householdPaymentStatusService.detail).mockResolvedValue({
      feeBatchId: 1,
      feeBatchName: 'Dot 12/2026',
      householdId: 1,
      apartmentNumber: '101',
      headName: 'Nguyen Van A',
      requiredVnd: 150000,
      paidVnd: 100000,
      outstandingVnd: 50000,
      status: 'PARTIALLY_PAID',
      invoiceStatus: 'PARTIALLY_PAID',
      items: [
        {
          feeCollectionId: 1, feeTypeId: 10, feeTypeName: 'Phi dien tich',
          requiredVnd: 100000, dueDate: '2026-12-10', status: 'PAID',
          latestEffectivePayment: {
            paymentId: 302, method: 'CASH', recordedAt: '2026-12-03T09:00:00',
            recordedBy: 'admin-moi', gatewayTxCode: null,
          },
          unfinishedQrTransactions: [],
        },
        {
          feeCollectionId: 3, feeTypeId: 10, feeTypeName: 'Phi dien tich (cu)',
          requiredVnd: 70000, dueDate: '2026-12-10', status: 'REPLACED',
          latestEffectivePayment: null, unfinishedQrTransactions: [],
        },
      ],
      unfinishedQrTransactions: [
        {
          qrTransactionId: 401, gatewayTxCode: null, createdAt: '2026-12-05T09:00:00',
          expiresAt: '2026-12-05T09:10:00', amountVnd: 50000, status: 'PENDING',
        },
      ],
      cancelledPayments: [
        {
          paymentId: 303, feeCollectionId: 1, feeTypeName: 'Phi dien tich', method: 'CASH',
          recordedAt: '2026-12-02T10:00:00', cancelReason: 'ghi nham so tien',
          cancelledBy: 'truong ban', cancelledAt: '2026-12-02T11:30:00',
        },
      ],
    });
  });

  it('shows the household payment-status table for the selected batch', async () => {
    render(<HouseholdPaymentStatusPage />);

    expect(await screen.findByText('Nguyen Van A')).toBeInTheDocument();
    expect(screen.getByText('Tran Thi B')).toBeInTheDocument();
    expect(screen.getByText('150.000 ₫')).toBeInTheDocument();
    expect(screen.getAllByText('Partially paid').length).toBeGreaterThan(0);
    expect(screen.getByText('No invoice yet')).toBeInTheDocument();
    expect(householdPaymentStatusService.list).toHaveBeenCalledWith(1, undefined, undefined);
  });

  it('shows replaced label, unfinished QR and cancelled history in household detail', async () => {
    render(<HouseholdPaymentStatusPage />);

    await screen.findByText('Nguyen Van A');
    await userEvent.click(screen.getAllByRole('button', { name: 'View' })[0]);

    expect(await screen.findByText(/admin-moi/)).toBeInTheDocument();
    expect(screen.getByText('Replaced')).toBeInTheDocument();
    expect(screen.getByText('Unfinished QR transactions')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.getByText('Cancelled payment history')).toBeInTheDocument();
    expect(screen.getByText('ghi nham so tien')).toBeInTheDocument();
    expect(householdPaymentStatusService.detail).toHaveBeenCalledWith(1, 1);
  });
});
