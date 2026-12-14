import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider } from '../context/AuthContext';
import { TOKEN_KEY } from '../services/api';
import InvoicePage from '../pages/InvoicePage';
import VehicleFeePage from '../pages/VehicleFeePage';
import { feeBatchService } from '../services/feeBatch.service';
import { invoiceService } from '../services/invoice.service';
import { householdService } from '../services/household.service';
import { vehicleFeeService, vehicleService } from '../services/vehicle.service';

vi.mock('../services/feeBatch.service', () => ({
  feeBatchService: { list: vi.fn(), getById: vi.fn() },
}));

vi.mock('../services/invoice.service', () => ({
  invoiceService: {
    list: vi.fn(), getById: vi.fn(), create: vi.fn(), cancel: vi.fn(), candidates: vi.fn(), myOverview: vi.fn(),
  },
}));

vi.mock('../services/payment.service', () => ({
  paymentService: {
    recordCash: vi.fn(), cancelPayment: vi.fn(),
    createQrForInvoice: vi.fn(), createQrForDonation: vi.fn(), confirmQr: vi.fn(),
    expireQr: vi.fn(), resolveQr: vi.fn(), confirmQrRefund: vi.fn(),
  },
}));

vi.mock('../services/household.service', () => ({
  householdService: { listAll: vi.fn() },
}));

vi.mock('../services/vehicle.service', () => ({
  vehicleFeeService: {
    list: vi.fn(), listAll: vi.fn(), create: vi.fn(), update: vi.fn(), createDayTicket: vi.fn(),
    renew: vi.fn(), markPaid: vi.fn(), remove: vi.fn(),
    listByVehicle: vi.fn(), listByVehicleAndMonth: vi.fn(),
  },
  vehicleService: { listAll: vi.fn(), searchMine: vi.fn() },
}));

vi.mock('../services/auth.service', () => ({
  authService: {
    validateToken: vi.fn().mockResolvedValue(true),
    logout: vi.fn().mockResolvedValue(undefined),
  },
}));

const invoice = {
  id: 5, code: 'HD-001', feeBatchId: 1, householdId: 7, householdCode: 'HH07',
  status: 'UNPAID', totalAmount: 250000, paidAmount: 0, remainingAmount: 250000,
  version: 4,
  items: [
    { id: 11, feeTypeId: 1, feeTypeName: 'Phi dien tich', amount: 100000, isPaid: false },
  ],
  payments: [],
  unpaidNotInvoicedItems: [],
  householdDonations: [],
  cancelledDonationPayments: [],
};

const vehicleFee = {
  id: 31, vehicleId: 7, monthYear: '2026-12', ticketType: 'MONTHLY',
  amount: 100000, isPaid: false,
};

function asResident() {
  localStorage.clear();
  const payload = btoa(JSON.stringify({ roles: ['USER'] })).replace(/=+$/g, '');
  localStorage.setItem(TOKEN_KEY, `header.${payload}.signature`);
}

describe('Resident billing pages (USER)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    asResident();
    vi.mocked(invoiceService.list).mockResolvedValue([invoice] as never);
    vi.mocked(invoiceService.myOverview).mockResolvedValue({ unpaidNotInvoicedItems: [], householdDonations: [] } as never);
    vi.mocked(invoiceService.getById).mockResolvedValue(invoice as never);
    vi.mocked(vehicleFeeService.listAll).mockResolvedValue([vehicleFee] as never);
    vi.mocked(vehicleService.searchMine).mockResolvedValue([
      { id: 7, licensePlate: '29A-11111' },
    ] as never);
    vi.mocked(vehicleFeeService.listByVehicle).mockResolvedValue({
      content: [vehicleFee], totalElements: 1, totalPages: 1, number: 0, size: 20,
    } as never);
    vi.mocked(vehicleFeeService.listByVehicleAndMonth).mockResolvedValue({
      content: [vehicleFee], totalElements: 1, totalPages: 1, number: 0, size: 20,
    } as never);
  });

  it('invoices: resident sees own invoices without admin-only loads or actions', async () => {
    render(
      <AuthProvider>
        <InvoicePage />
      </AuthProvider>,
    );

    expect(await screen.findByText('HD-001')).toBeTruthy();
    // Không gọi API quản trị (đợt thu/danh sách hộ) vốn sẽ 403 với cư dân.
    expect(feeBatchService.list).not.toHaveBeenCalled();
    expect(householdService.listAll).not.toHaveBeenCalled();
    expect(invoiceService.candidates).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Create invoice' })).toBeNull();
    expect(screen.queryByText('Load eligible households')).toBeNull();

    // Mở chi tiết: vẫn tạo được QR đóng tiền, nhưng không có ghi tiền mặt / hủy hóa đơn.
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'View' }));
    await user.click(await screen.findByRole('tab', { name: 'Fee items' }));
    expect(await screen.findByRole('button', { name: 'Create QR payment' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Record cash payment' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Cancel invoice' })).toBeNull();
  });

  it('vehicle fees: resident sees own vehicle fees read-only by license plate', async () => {
    render(
      <AuthProvider>
        <VehicleFeePage />
      </AuthProvider>,
    );

    // Biển số hiện ở ô lọc theo xe và ở cột xe của bảng.
    expect((await screen.findAllByText('29A-11111')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/12\/2026/)).toBeTruthy();
    expect(vehicleService.searchMine).toHaveBeenCalled();
    expect(vehicleService.listAll).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'New parking fee' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mark paid' })).toBeNull();
    await waitFor(() => expect(screen.queryByText('Fee batch')).toBeNull());
  });
});
