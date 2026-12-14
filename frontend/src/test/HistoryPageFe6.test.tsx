import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import HistoryPage from '../pages/HistoryPage';
import { historyService } from '../services/history.service';

vi.mock('../services/history.service', () => ({
  historyService: {
    list: vi.fn(),
    listByEntityType: vi.fn(),
    listByActionType: vi.fn(),
    listByEntity: vi.fn(),
  },
}));

const row = {
  id: 11, entityType: 'Household', entityId: '3', actionType: 'CREATE',
  timestamp: '2026-12-10T08:00:00', performedBy: 'admin', details: 'householdCode: -> HH03',
};

function renderPage() {
  return render(
    <MemoryRouter>
      <HistoryPage />
    </MemoryRouter>,
  );
}

describe('HistoryPage details, actor and drill-down (FE-6)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(historyService.list).mockResolvedValue({
      content: [row], totalElements: 21, totalPages: 3, number: 0, size: 10,
    } as never);
    vi.mocked(historyService.listByEntity).mockResolvedValue([row] as never);
  });

  it('shows details and performedBy columns, links to the entity page and drills down by entity', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('householdCode: -> HH03')).toBeTruthy();
    expect(screen.getByText('admin')).toBeTruthy();

    const link = screen.getByRole('link', { name: 'View the Household list' });
    expect(link.getAttribute('href')).toBe('/households');

    await user.click(screen.getByRole('button', { name: 'View entity history' }));
    expect(historyService.listByEntity).toHaveBeenCalledWith('Household', '3');
    // HIST-05: lịch sử đối tượng hiện trong Drawer có tiêu đề nhãn nghiệp vụ.
    expect(await screen.findByText(/History of Household #3/)).toBeTruthy();
  });

  it('pages through the main list with the standard page sizes', async () => {
    vi.mocked(historyService.list).mockImplementation(async (page?: number) => ({
      content: [{ ...row, id: 100 + (page ?? 0) }], totalElements: 21, totalPages: 3, number: page ?? 0, size: 10,
    } as never));
    const user = userEvent.setup();
    renderPage();

    await screen.findByText('householdCode: -> HH03');
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(historyService.list).toHaveBeenCalledWith(1, 10);
  });
});
