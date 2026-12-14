import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import DashboardPage from '../pages/DashboardPage';
import { householdService, residentService } from '../services/household.service';
import { donationCampaignService } from '../services/donation.service';
import { populationChangeService } from '../services/populationChange.service';
import { feeCollectionService } from '../services/fee.service';

vi.mock('../services/household.service', () => ({
  householdService: { list: vi.fn() },
  residentService: { list: vi.fn() },
}));

vi.mock('../services/donation.service', () => ({
  donationCampaignService: { listActive: vi.fn() },
  donationTypeService: { listActive: vi.fn() },
}));

vi.mock('../services/populationChange.service', () => ({
  populationChangeService: { list: vi.fn(), create: vi.fn() },
}));

vi.mock('../services/fee.service', () => ({
  feeCollectionService: { statistics: vi.fn() },
}));

describe('DashboardPage (FE-1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(householdService.list).mockResolvedValue({ totalElements: 11 } as never);
    vi.mocked(residentService.list).mockResolvedValue({ totalElements: 22 } as never);
    vi.mocked(donationCampaignService.listActive).mockResolvedValue([{ id: 1 }] as never);
    vi.mocked(feeCollectionService.statistics).mockResolvedValue({
      expectedAmount: 100, collectedAmount: 50, collectionRate: 50,
    });
    vi.mocked(populationChangeService.list).mockResolvedValue({
      content: [{ isApproved: false }, { isApproved: true }, { isApproved: false }],
      totalElements: 3, totalPages: 1, number: 0, size: 20,
    } as never);
  });

  it('counts pending population changes via list() instead of the removed pending endpoint', async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Pending population changes')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(populationChangeService.list).toHaveBeenCalled();
    expect((populationChangeService as unknown as Record<string, unknown>).pending).toBeUndefined();
  });

  it('shows action shortcuts derived from the loaded numbers (UX-5)', async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    // Pending > 0 và tỷ lệ thu < 100% nên có lối tắt xử lý; households luôn có lối tắt quản lý.
    expect(await screen.findByRole('button', { name: /Review changes/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /View campaigns/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /View payment status/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Manage households/ })).toBeTruthy();
  });

  it('always shows shortcuts even when figures are zero or complete (DASH-01)', async () => {
    vi.mocked(populationChangeService.list).mockResolvedValue({
      content: [{ isApproved: true }], totalElements: 1, totalPages: 1, number: 0, size: 20,
    } as never);
    vi.mocked(donationCampaignService.listActive).mockResolvedValue([] as never);
    vi.mocked(feeCollectionService.statistics).mockResolvedValue({
      expectedAmount: 100, collectedAmount: 100, collectionRate: 100,
    });
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Pending population changes')).toBeTruthy();
    // DASH-01: lối tắt luôn hiện ở mọi thẻ kể cả khi không có gì chờ xử lý / đã thu đủ.
    expect(screen.getByRole('button', { name: /Review changes/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /View campaigns/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /View payment status/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Manage households/ })).toBeTruthy();
    // DASH-03: phần trăm giữ một chữ số thập phân.
    expect(screen.getByText('100.0%')).toBeTruthy();
    // DASH-02: tháng đọc được thay vì mã YYYY-MM trần.
    expect(screen.getByText(/Collection rate in \d{2}\/\d{4}/)).toBeTruthy();
  });
});
