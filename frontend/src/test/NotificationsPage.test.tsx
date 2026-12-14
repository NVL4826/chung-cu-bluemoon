import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { pickByLabel } from './selectHelper';
import NotificationsPage from '../pages/NotificationsPage';
import { notificationService } from '../services/notification.service';
import { TOKEN_KEY } from '../services/api';
import { AuthProvider } from '../context/AuthContext';

vi.mock('../services/auth.service', () => ({
  authService: {
    validateToken: vi.fn().mockResolvedValue(true),
    logout: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../services/notification.service', () => ({
  notificationService: {
    send: vi.fn(),
    listForAdmin: vi.fn(),
    getForAdmin: vi.fn(),
    retract: vi.fn(),
    listMine: vi.fn(),
    getMine: vi.fn(),
  },
}));

vi.mock('../services/household.service', () => ({
  householdService: {
    listAll: vi.fn().mockResolvedValue([
      { id: 3, householdCode: 'HH03', apartmentNumber: 'A103' },
    ]),
  },
}));

vi.mock('../services/feeBatch.service', () => ({
  feeBatchService: {
    list: vi.fn().mockResolvedValue([
      { id: 7, name: 'Service fee Dec 2026', period: '2026-12', status: 'ISSUED' },
    ]),
  },
}));

function tokenWithRoles(roles: string[]): string {
  const payload = btoa(JSON.stringify({ roles })).replace(/=+$/g, '');
  return `header.${payload}.signature`;
}

const note = {
  id: 1, title: 'Water maintenance', content: 'Water off on Sunday 8-11h', audience: 'ALL',
  householdId: null, feeBatchId: null, active: true, sentAt: '2026-12-12T09:00:00',
  createdBy: 'admin', systemGenerated: false,
};

describe('NotificationsPage (UC051-053)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notificationService.listForAdmin).mockResolvedValue([note] as never);
    vi.mocked(notificationService.listMine).mockResolvedValue([note] as never);
    vi.mocked(notificationService.getForAdmin).mockResolvedValue(note as never);
    vi.mocked(notificationService.getMine).mockResolvedValue(note as never);
    vi.mocked(notificationService.send).mockResolvedValue(note as never);
    vi.mocked(notificationService.retract).mockResolvedValue({ ...note, active: false } as never);
  });

  it('admin previews then sends a household notification and can retract it', async () => {
    localStorage.setItem(TOKEN_KEY, tokenWithRoles(['ADMIN']));
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <NotificationsPage />
      </AuthProvider>,
    );

    expect(await screen.findByText('Water maintenance')).toBeTruthy();
    expect(notificationService.listMine).not.toHaveBeenCalled();

    // UX-6: gửi thông báo ở tab Send notification riêng.
    await user.click(screen.getByRole('tab', { name: /Send notification/ }));
    await user.type(await screen.findByLabelText('Notification title'), 'Elevator check');
    await user.type(screen.getByLabelText('Notification content'), 'Elevator B inspected Friday.');
    await pickByLabel(user, 'Audience', 'One specific household');
    await pickByLabel(user, 'Recipient household', 'HH03 · A103');

    await user.click(screen.getByRole('button', { name: 'Check before sending' }));
    expect((await screen.findAllByText(/Elevator B inspected Friday/)).length).toBeGreaterThan(0);
    expect(notificationService.send).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Send notification' }));
    expect(notificationService.send).toHaveBeenCalledWith({
      title: 'Elevator check', content: 'Elevator B inspected Friday.', audience: 'HOUSEHOLD', householdId: 3,
    });

    await user.click(screen.getByRole('tab', { name: /Notifications/ }));
    await user.click(await screen.findByRole('button', { name: 'Retract notification' }));
    // UX-6: thu hồi phải xác nhận qua Modal.
    await user.click(await screen.findByRole('button', { name: 'Confirm retract' }));
    expect(notificationService.retract).toHaveBeenCalledWith(1);
  });

  it('resident sees own inbox and opens a notification', async () => {
    localStorage.setItem(TOKEN_KEY, tokenWithRoles(['USER']));
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <NotificationsPage />
      </AuthProvider>,
    );

    expect(await screen.findByText('Water maintenance')).toBeTruthy();
    expect(notificationService.listForAdmin).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'View notification' }));
    expect(notificationService.getMine).toHaveBeenCalledWith(1);
    expect(await screen.findByText(/Water off on Sunday/)).toBeTruthy();
  });
});
