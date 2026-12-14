import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import Nv01StatisticsPage from '../pages/Nv01StatisticsPage';
import { nv01StatisticsService } from '../services/nv01Statistics.service';

vi.mock('../services/nv01Statistics.service', () => ({
  nv01StatisticsService: { residents: vi.fn(), apartments: vi.fn() },
}));

describe('Nv01StatisticsPage (UC004/UC014)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(nv01StatisticsService.residents).mockResolvedValue({
      criterion: 'AGE',
      scope: 'RESIDING',
      viewedAt: '2026-12-14 10:00',
      total: 4,
      rows: [
        { value: 'AGE_0_5', count: 1, percentage: 25.0 },
        { value: 'AGE_6_17', count: 1, percentage: 25.0 },
        { value: 'AGE_18_59', count: 1, percentage: 25.0 },
        { value: 'AGE_60_PLUS', count: 1, percentage: 25.0 },
      ],
    });
    vi.mocked(nv01StatisticsService.apartments).mockResolvedValue({
      criterion: 'STATUS',
      viewedAt: '2026-12-14 10:00',
      total: 4,
      empty: false,
      rows: [
        { value: 'EMPTY', count: 2, percentage: 50.0 },
        { value: 'OCCUPIED', count: 2, percentage: 50.0 },
      ],
    });
  });

  it('shows default population age table and apartment status table', async () => {
    render(<MemoryRouter><Nv01StatisticsPage /></MemoryRouter>);

    // UC004/UC014: chỉ chạy khi bấm Thống kê.
    expect(nv01StatisticsService.residents).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Run statistics' }));
    expect(await screen.findByText('0–5 years')).toBeInTheDocument();
    expect(screen.getByText('60 years and over')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /Apartment statistics/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Run statistics' }));
    expect(await screen.findByText('Occupied')).toBeInTheDocument();
    expect(screen.getByText('Empty')).toBeInTheDocument();
    expect(nv01StatisticsService.residents).toHaveBeenCalledWith('AGE', 'RESIDING');
    expect(nv01StatisticsService.apartments).toHaveBeenCalledWith('STATUS');
  });

  it('shows the empty-catalog notice instead of an apartment table', async () => {
    vi.mocked(nv01StatisticsService.apartments).mockResolvedValue({
      criterion: 'STATUS',
      viewedAt: '2026-12-14 10:00',
      total: 0,
      empty: true,
      rows: [],
    });

    render(<MemoryRouter><Nv01StatisticsPage /></MemoryRouter>);

    await userEvent.click(await screen.findByRole('tab', { name: /Apartment statistics/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Run statistics' }));
    expect(await screen.findByText(/No apartment data yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add apartment' })).toBeInTheDocument();
    expect(screen.queryByText('Occupied')).not.toBeInTheDocument();
  });
});
