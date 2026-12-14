import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import InvoicePage from '../pages/InvoicePage';
import { feeBatchService } from '../services/feeBatch.service';
import { invoiceService } from '../services/invoice.service';
import { paymentService } from '../services/payment.service';
import { householdService } from '../services/household.service';
import { feeCollectionService } from '../services/fee.service';
import { AuthProvider } from '../context/AuthContext';
import { TOKEN_KEY } from '../services/api';

vi.mock('../services/feeBatch.service', () => ({
  feeBatchService: { list: vi.fn(), getById: vi.fn() },
}));

vi.mock('../services/invoice.service', () => ({
  invoiceService: {
    list: vi.fn(), getById: vi.fn(), create: vi.fn(), cancel: vi.fn(), candidates: vi.fn(), myOverview: vi.fn(),
  },
}));

vi.mock('../services/fee.service', () => ({
  feeCollectionService: { listByHousehold: vi.fn() },
}));

vi.mock('../services/payment.service', () => ({
  paymentService: {
    recordCash: vi.fn(), cancelPayment: vi.fn(), getQr: vi.fn(),
    createQrForInvoice: vi.fn(), createQrForDonation: vi.fn(), confirmQr: vi.fn(),
    expireQr: vi.fn(), resolveQr: vi.fn(), confirmQrRefund: vi.fn(),
  },
}));

vi.mock('../services/household.service', () => ({
  householdService: { listAll: vi.fn() },
}));

const invoiceDetail = {
  id: 5, code: 'HD-001', feeBatchId: 1, householdId: 7, householdCode: 'HH07',
  status: 'UNPAID', totalAmount: 250000, paidAmount: 0, remainingAmount: 250000,
  version: 4,
  items: [
    { id: 11, feeTypeId: 1, feeTypeName: 'Phi dien tich', amount: 100000, isPaid: false },
    { id: 12, feeTypeId: 2, feeTypeName: 'Phi xe', amount: 150000, isPaid: false },
  ],
  payments: [{
    id: 301, invoiceId: 5, method: 'QR', amountVnd: 100000, status: 'EFFECTIVE',
    gatewayTxCode: 'QR-OLD', feeCollectionIds: [11], recordedBy: 'admin', recordedAt: '2026-12-01T09:00:00',
  }],
  unpaidNotInvoicedItems: [
    { id: 21, feeTypeId: 3, feeTypeName: 'Phi khac', amount: 50000, isPaid: false },
  ],
  householdDonations: [{
    donationId: 41, campaignId: 9, campaignName: 'Quy Tet', amountVnd: 200000,
    registrationStatus: 'REGISTERED', latestQrStatus: 'PENDING', latestQrGatewayTxCode: 'QR-DON',
  }],
  cancelledDonationPayments: [],
};

describe('InvoicePage (FE-2, UC039-042)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(feeBatchService.list).mockResolvedValue([
      { id: 1, name: 'Dot 12/2026', period: '2026-12', status: 'ISSUED', version: 2 },
      { id: 2, name: 'Dot nhap', period: '2027-01', status: 'DRAFT', version: 0 },
    ] as never);
    vi.mocked(feeBatchService.getById).mockResolvedValue({
      id: 1, name: 'Dot 12/2026', period: '2026-12', status: 'ISSUED', version: 2,
    } as never);
    vi.mocked(householdService.listAll).mockResolvedValue([
      { id: 7, householdCode: 'HH07', apartmentNumber: '101' },
    ] as never);
    vi.mocked(invoiceService.list).mockResolvedValue([invoiceDetail] as never);
    vi.mocked(invoiceService.getById).mockResolvedValue(invoiceDetail as never);
    vi.mocked(invoiceService.create).mockResolvedValue({} as never);
    vi.mocked(invoiceService.cancel).mockResolvedValue({} as never);
    vi.mocked(invoiceService.candidates).mockResolvedValue([
      {
        householdId: 7, snapshotApartmentNumber: '101', snapshotHeadName: 'Nguyen Van A',
        capability: 'NO_INVOICE', canCreate: true, totalDueVnd: 250000, activeItemCount: 2,
      },
      {
        householdId: 8, snapshotApartmentNumber: '102', snapshotHeadName: 'Tran Thi B',
        capability: 'HAS_ACTIVE_INVOICE', canCreate: false, activeInvoiceId: 6,
        activeInvoiceCode: 'HD-002', totalDueVnd: 100000, activeItemCount: 1,
      },
    ] as never);
    vi.mocked(paymentService.recordCash).mockResolvedValue({} as never);
    vi.mocked(paymentService.cancelPayment).mockResolvedValue({} as never);
    vi.mocked(invoiceService.myOverview).mockResolvedValue({
      unpaidNotInvoicedItems: [], householdDonations: [],
    } as never);
    vi.mocked(feeCollectionService.listByHousehold).mockResolvedValue([
      { id: 11, feeBatchId: 1, feeTypeId: 1, feeTypeName: 'Phi dien tich', amount: 100000, isPaid: false, basisDescription: '80 m² × 1.250 ₫/m²/kỳ = 100.000 ₫', dueDate: '2026-12-20' },
      { id: 12, feeBatchId: 1, feeTypeId: 2, feeTypeName: 'Phi xe', amount: 150000, isPaid: false, basisDescription: 'Xe 29A-11111: 150.000 ₫', dueDate: '2026-12-20' },
    ] as never);
    vi.mocked(paymentService.createQrForInvoice).mockResolvedValue({
      id: 90, invoiceId: 5, amountVnd: 250000, status: 'PENDING',
      gatewayTxCode: 'QR-NEW', expiresAt: '2026-12-14T10:10:00', createdAt: '2026-12-14T10:00:00',
      qrPayload: 'BLUEMOON|QR|TX:QR-NEW|AMOUNT:250000',
    });
    vi.mocked(paymentService.createQrForDonation).mockResolvedValue({
      id: 91, donationId: 41, amountVnd: 200000, status: 'PENDING',
      gatewayTxCode: 'QR-DON-NEW', expiresAt: '2026-12-14T10:10:00', createdAt: '2026-12-14T10:00:00',
      qrPayload: 'BLUEMOON|QR|TX:QR-DON-NEW|AMOUNT:200000',
    });
    vi.mocked(paymentService.getQr).mockResolvedValue({
      id: 90, invoiceId: 5, amountVnd: 250000, status: 'NEEDS_PROCESSING',
      gatewayTxCode: 'QR-NEW', expiresAt: '2026-12-14T10:10:00', createdAt: '2026-12-14T10:00:00',
    } as never);
    vi.mocked(paymentService.confirmQr).mockResolvedValue({
      id: 90, invoiceId: 5, amountVnd: 100000, status: 'NEEDS_PROCESSING',
      gatewayTxCode: 'QR-NEW', expiresAt: '2026-12-14T10:10:00', createdAt: '2026-12-14T10:00:00',
    });
    vi.mocked(paymentService.resolveQr).mockResolvedValue({
      id: 90, invoiceId: 5, amountVnd: 100000, status: 'NEEDS_REFUND',
      gatewayTxCode: 'QR-NEW', expiresAt: '2026-12-14T10:10:00', createdAt: '2026-12-14T10:00:00',
    });
    vi.mocked(paymentService.confirmQrRefund).mockResolvedValue({
      id: 90, invoiceId: 5, amountVnd: 100000, status: 'REFUNDED',
      gatewayTxCode: 'QR-NEW', expiresAt: '2026-12-14T10:10:00', createdAt: '2026-12-14T10:00:00',
    });
  });

  it('creates an invoice for a candidate household with the batch version', async () => {
    const user = userEvent.setup();
    render(<InvoicePage />);

    const createButtons = await screen.findAllByRole('button', { name: 'Create invoice' });
    expect(createButtons).toHaveLength(2);
    expect(createButtons[0]).not.toBeDisabled();
    expect(createButtons[1]).toBeDisabled();
    await user.click(createButtons[0]);
    expect(await screen.findByText(/Preview invoice/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Confirm creating invoice' }));

    await waitFor(() => expect(invoiceService.create).toHaveBeenCalledWith({
      feeBatchId: 1, householdId: 7, batchVersion: 2,
    }));
  });

  it('records cash only for the fee items left selected', async () => {
    const user = userEvent.setup();
    render(<InvoicePage />);

    await user.click(await screen.findByRole('button', { name: 'View' }));
    // UX-4: chi tiết hoá đơn dạng Tabs — khoản mục ở tab Fee items.
    await user.click(screen.getByRole('tab', { name: /Fee items/ }));
    const second = await screen.findByLabelText('Select Phi xe item');
    await user.click(second);
    await user.click(screen.getByRole('button', { name: 'Record cash payment' }));
    expect((await screen.findAllByText(/Confirm cash received/)).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Confirm cash received' }));

    await waitFor(() => expect(paymentService.recordCash).toHaveBeenCalledWith({
      invoiceId: 5, feeCollectionIds: [11],
    }));
  });

  it('resident creates a QR and sees a scannable code with no manual confirm controls', async () => {
    const user = userEvent.setup();
    const payload = btoa(JSON.stringify({ roles: ['USER'] })).replace(/=+$/g, '');
    localStorage.clear();
    localStorage.setItem(TOKEN_KEY, `header.${payload}.signature`);
    localStorage.setItem('auth_username', 'cu.dan');
    render(<AuthProvider><InvoicePage /></AuthProvider>);
    await user.click(await screen.findByRole('button', { name: 'View' }));
    await user.click(screen.getByRole('tab', { name: /Fee items/ }));
    await user.click(await screen.findByRole('button', { name: 'Create QR payment' }));
    await user.click(await screen.findByRole('button', { name: 'Confirm creating QR payment' }));
    expect(paymentService.createQrForInvoice).toHaveBeenCalledWith(5, [11, 12]);
    // Cư dân thấy mã QR để quét + hướng dẫn, không thấy mã cổng/không xác nhận tay.
    expect(await screen.findByText(/Scan this QR code/)).toBeTruthy();
    expect(screen.queryByText('QR-NEW')).toBeNull();
    expect(screen.queryByLabelText('Gateway payment succeeded')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Confirm QR payment' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Resolve as applied' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Check payment result' }));
    expect(await screen.findByText(/needs handling outside the system/i)).toBeTruthy();
    expect(paymentService.resolveQr).not.toHaveBeenCalled();
  });

  it('admin sees no create-QR button on invoice items', async () => {
    render(<InvoicePage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'View' }));
    await user.click(screen.getByRole('tab', { name: /Fee items/ }));
    expect(await screen.findByRole('button', { name: 'Record cash payment' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Create QR payment' })).toBeNull();
  });

  it('cancels a QR payment only with refund code and external confirmation', async () => {
    const user = userEvent.setup();
    render(<InvoicePage />);

    await user.click(await screen.findByRole('button', { name: 'View' }));
    // UX-4: thanh toán đã ghi nằm ở tab Payment / QR.
    await user.click(screen.getByRole('tab', { name: 'Payment' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel payment' }));
    await user.type(screen.getByLabelText('Cancel payment reason'), 'Wrong amount');
    await user.type(screen.getByLabelText('Refund transaction code'), 'REF-1');
    await user.click(screen.getByLabelText('External refund confirmed'));
    await user.click(screen.getByRole('button', { name: 'Confirm cancel payment' }));

    await waitFor(() => expect(paymentService.cancelPayment).toHaveBeenCalledWith(301, {
      reason: 'Wrong amount', refundTxCode: 'REF-1', refundConfirmed: true,
    }));
  });

  it('cancels the invoice with a reason and its current version', async () => {
    const user = userEvent.setup();
    render(<InvoicePage />);

    await user.click(await screen.findByRole('button', { name: 'View' }));
    await user.click(screen.getByRole('tab', { name: 'Cancel invoice' }));
    const reason = await screen.findByLabelText('Cancel invoice reason');
    expect(reason).toHaveAttribute('maxlength', '500');
    await user.type(reason, 'Wrong household');
    await user.click(screen.getByRole('button', { name: 'Cancel invoice' }));
    const dialogs = await screen.findAllByRole('dialog');
    const confirmDialog = dialogs[dialogs.length - 1];
    await user.click(within(confirmDialog).getByRole('button', { name: 'Cancel invoice' }));

    await waitFor(() => expect(invoiceService.cancel).toHaveBeenCalledWith(5, {
      reason: 'Wrong household', version: 4,
    }));
  });

  it('resident creates a QR for a registered household donation from the detail', async () => {
    const user = userEvent.setup();
    const payload = btoa(JSON.stringify({ roles: ['USER'] })).replace(/=+$/g, '');
    localStorage.clear();
    localStorage.setItem(TOKEN_KEY, `header.${payload}.signature`);
    localStorage.setItem('auth_username', 'cu.dan');
    render(<AuthProvider><InvoicePage /></AuthProvider>);
    await user.click(await screen.findByRole('button', { name: 'View' }));
    await user.click(screen.getByRole('tab', { name: /Donations/ }));
    await user.click(await screen.findByRole('button', { name: 'Create donation QR' }));
    await user.click(await screen.findByRole('button', { name: 'Confirm creating QR payment' }));

    await waitFor(() => expect(paymentService.createQrForDonation).toHaveBeenCalledWith(41));
    expect(await screen.findByText(/Scan this QR code/)).toBeTruthy();
  });
});
