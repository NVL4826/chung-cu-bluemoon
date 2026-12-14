import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { pickByLabel } from './selectHelper';
import Nv07StatisticsPage from '../pages/Nv07StatisticsPage';
import { nv07StatisticsService } from '../services/nv07Statistics.service';

vi.mock('../services/nv07Statistics.service', () => ({
  nv07StatisticsService: {
    householdQuery: vi.fn(),
    typeSummary: vi.fn(),
    householdCounts: vi.fn(),
    donationCampaignOptions: vi.fn(),
    donationStats: vi.fn(),
    parkingStats: vi.fn(),
    parkingHouseholds: vi.fn(),
    overdueHouseholds: vi.fn(),
  },
}));

vi.mock('../services/feeBatch.service', () => ({
  feeBatchService: {
    list: vi.fn().mockResolvedValue([
      { id: 7, name: 'Service fee Dec 2026', period: '2026-12', status: 'ISSUED' },
    ]),
  },
}));

vi.mock('../services/fee.service', () => ({
  feeTypeService: {
    listAll: vi.fn().mockResolvedValue([
      { id: 2, name: 'Parking fee', calculationType: 'PER_VEHICLE', active: true },
    ]),
  },
}));

vi.mock('../services/household.service', () => ({
  householdService: {
    listAll: vi.fn().mockResolvedValue([
      { id: 3, householdCode: 'HH03', apartmentNumber: 'A103', headName: 'Tran Van B' },
    ]),
  },
}));

vi.mock('../services/donation.service', () => ({
  donationTypeService: {
    listActive: vi.fn().mockResolvedValue([
      { id: 4, name: 'Tet gifts', active: true },
    ]),
  },
}));

describe('Nv07StatisticsPage (UC057-062)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(nv07StatisticsService.householdQuery).mockResolvedValue({
      viewedAt: '2026-12-14T10:00', feeBatchId: 7, feeBatchName: 'Service fee Dec 2026',
      batchRequiredVnd: 3000000, batchPaidVnd: 1000000, batchOutstandingVnd: 2000000,
      listedRequiredVnd: 500000, listedPaidVnd: 500000, listedOutstandingVnd: 0,
      rows: [{
        householdId: 3, apartmentNumber: 'A103', headName: 'Tran Van B',
        requiredVnd: 500000, paidVnd: 500000, outstandingVnd: 0, status: 'PAID',
      }],
      detail: {
        householdId: 3, apartmentNumber: 'A103', headName: 'Tran Van B',
        requiredVnd: 500000, paidVnd: 500000, outstandingVnd: 0, status: 'PAID',
        items: [{
          feeTypeId: 2, feeTypeName: 'Parking fee', requiredVnd: 500000, paidVnd: 500000,
          outstandingVnd: 0, dueDate: '2026-12-10', voided: true, replaced: false,
        }],
      },
    } as never);
    vi.mocked(nv07StatisticsService.typeSummary).mockResolvedValue({
      viewedAt: '2026-12-14T10:00', feeBatchId: 7, feeBatchName: 'Service fee Dec 2026',
      rows: [{
        feeTypeId: 2, feeTypeName: 'Parking fee', requiredVnd: 500000, paidVnd: 200000,
        outstandingVnd: 300000, householdsWithFee: 4, householdsPaid: 2,
      }],
      totalRequiredVnd: 500000, totalPaidVnd: 200000, totalOutstandingVnd: 300000,
    } as never);
    vi.mocked(nv07StatisticsService.householdCounts).mockResolvedValue({
      viewedAt: '2026-12-14T10:00', feeBatchId: 7, feeBatchName: 'Service fee Dec 2026',
      cutoffDate: '2026-12-14', totalHouseholds: 10, paidAll: 6, unpaidAll: 4,
      unpaidOverdue: 3, unpaidNotOverdue: 1,
    } as never);
    vi.mocked(nv07StatisticsService.overdueHouseholds).mockResolvedValue({
      viewedAt: '2026-12-14T10:00', feeBatchId: 7, feeBatchName: 'Service fee Dec 2026',
      cutoffDate: '2026-12-14', overdueOnly: true, totalOutstandingVnd: 300000, householdCount: 1,
      households: [{
        householdId: 3, apartmentNumber: 'A103', headName: 'Tran Van B', outstandingVnd: 300000,
        items: [{
          feeTypeId: 2, feeTypeName: 'Parking fee', requiredVnd: 500000, paidVnd: 200000,
          outstandingVnd: 300000, dueDate: '2026-12-10', voided: false, replaced: false,
        }],
      }],
    } as never);
    vi.mocked(nv07StatisticsService.donationCampaignOptions).mockResolvedValue([
      {
        campaignId: 9, campaignName: 'Tet gifts 2026', donationTypeName: 'Tet gifts',
        startDate: '2026-12-01', endDate: '2026-12-20', displayStatus: 'OPEN', closedByTime: false,
      },
    ] as never);
    vi.mocked(nv07StatisticsService.donationStats).mockResolvedValue({
      viewedAt: '2026-12-14T10:00', campaignId: 9, campaignName: 'Tet gifts 2026',
      campaignStatus: 'OPEN', donationTypeName: 'Tet gifts', startDate: '2026-12-01',
      endDate: '2026-12-20', targetAmount: 10000000, donatedTotalVnd: 700000,
      donatingHouseholds: 2, registeredUnpaidHouseholds: 1, achievement: '7.0%',
      lines: [{
        donationId: 21, householdId: 3, apartmentNumber: 'A103', headName: 'Tran Van B',
        amountVnd: 400000, donationDate: '2026-12-12', recordedAt: '2026-12-12T15:30:00',
      }],
    } as never);
    vi.mocked(nv07StatisticsService.parkingStats).mockResolvedValue({
      viewedAt: '2026-12-14T10:00', totalVehicles: 12, householdsWithVehicles: 8,
      byType: [
        { type: 'MOTORBIKE', count: 9 },
        { type: 'CAR', count: 3 },
      ],
      message: null,
    } as never);
    vi.mocked(nv07StatisticsService.parkingHouseholds).mockResolvedValue({
      viewedAt: '2026-12-14T10:00', vehicleType: 'CAR', message: null,
      households: [{
        householdId: 3, apartmentNumber: 'A103', headName: 'Tran Van B',
        motorbikeCount: 0, carCount: 1, totalCount: 1,
      }],
    } as never);
  });

  it('UC057/058/059/062 queries by fee batch with cutoff date', async () => {
    const user = userEvent.setup();
    render(<Nv07StatisticsPage />);

    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(nv07StatisticsService.householdQuery).toHaveBeenCalledWith(7, expect.anything());
    expect((await screen.findAllByText('Tran Van B')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText(/3,000,000|3\.000\.000|3000000/)).length).toBeGreaterThan(0);
    // NV07-04/06: trạng thái hộ đã dịch + nút Chi tiết trên dòng tải chi tiết từng khoản.
    expect(screen.getByText('Paid in full')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Details' }));
    expect(nv07StatisticsService.householdQuery).toHaveBeenCalledWith(7, expect.objectContaining({ householdId: 3 }));
    expect(await screen.findByText(/Replaced \(voided\)/)).toBeTruthy();

    // Tổng hợp theo loại phí ở tab By fee type.
    await user.click(screen.getByRole('tab', { name: /By fee type/ }));
    await user.click(screen.getByRole('button', { name: 'Run type summary' }));
    expect(nv07StatisticsService.typeSummary).toHaveBeenCalledWith(7);
    expect((await screen.findAllByText('Parking fee')).length).toBeGreaterThan(0);

    // NV07-01: đếm hộ là tab riêng; ngày chốt mặc định hôm nay nên xóa trước khi gõ ngày khác.
    await user.click(screen.getByRole('tab', { name: /Households by batch/ }));
    const cutoffInput = await screen.findByLabelText('Counts cutoff date');
    await user.clear(cutoffInput);
    await user.type(cutoffInput, '12/14/2026{enter}');
    await user.click(screen.getByRole('button', { name: 'Run household counts' }));
    expect(nv07StatisticsService.householdCounts).toHaveBeenCalledWith(7, '2026-12-14');
    expect(await screen.findByText('Total households')).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: /Overdue/ }));
    await user.click(screen.getByLabelText(/Overdue households only/));
    await user.click(screen.getByRole('button', { name: 'List households' }));
    expect(nv07StatisticsService.overdueHouseholds).toHaveBeenCalledWith(
      7, expect.objectContaining({ overdueOnly: true }),
    );
  });

  it('UC060 donation statistics drill-down shows recordedAt per line', async () => {
    const user = userEvent.setup();
    render(<Nv07StatisticsPage />);

    await user.click(screen.getByRole('tab', { name: /Donations/ }));
    // NV07-10: danh sách đợt đóng góp tự tải khi mở tab.
    expect(await screen.findByText('Tet gifts 2026')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'View donation statistics' }));
    expect(nv07StatisticsService.donationStats).toHaveBeenCalledWith(9, true);
    expect(await screen.findByText(/2026-12-12T15:30/)).toBeTruthy();
  });

  it('UC061 parking overview and drill-down by vehicle type', async () => {
    const user = userEvent.setup();
    render(<Nv07StatisticsPage />);

    await user.click(screen.getByRole('tab', { name: /Parking/ }));
    await user.click(screen.getByRole('button', { name: 'Run parking statistics' }));
    expect(nv07StatisticsService.parkingStats).toHaveBeenCalled();
    expect((await screen.findAllByText('Motorbike')).length).toBeGreaterThan(0);

    await pickByLabel(user, 'Vehicle type', 'Car');
    await user.click(screen.getByRole('button', { name: 'Households by vehicle' }));
    expect(nv07StatisticsService.parkingHouseholds).toHaveBeenCalledWith('CAR');
    expect((await screen.findAllByText('Tran Van B')).length).toBeGreaterThan(0);
  });
});
