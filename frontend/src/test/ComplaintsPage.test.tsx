import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen , within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { pickByLabel } from './selectHelper';
import ComplaintsPage from '../pages/ComplaintsPage';
import { complaintService } from '../services/complaint.service';
import { TOKEN_KEY } from '../services/api';
import { AuthProvider } from '../context/AuthContext';

vi.mock('../services/auth.service', () => ({
  authService: {
    validateToken: vi.fn().mockResolvedValue(true),
    logout: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../services/complaint.service', () => ({
  complaintService: {
    submit: vi.fn(),
    listMine: vi.fn(),
    getMine: vi.fn(),
    listForAdmin: vi.fn(),
    getForAdmin: vi.fn(),
    receive: vi.fn(),
    process: vi.fn(),
  },
}));

function tokenWithRoles(roles: string[]): string {
  const payload = btoa(JSON.stringify({ roles })).replace(/=+$/g, '');
  return `header.${payload}.signature`;
}

const complaint = {
  id: 1, householdId: 2, householdLabel: 'HH01 - A101', type: 'COMPLAINT',
  title: 'Noisy corridor', content: 'Noise every night', status: 'NOT_RECEIVED',
  submittedAt: '2026-12-10T08:00:00', submittedBy: 'an.nguyen',
};
const received = { ...complaint, id: 2, title: 'Water leak', status: 'RECEIVED' };

describe('ComplaintsPage (UC054-056)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(complaintService.listForAdmin).mockResolvedValue([complaint, received] as never);
    vi.mocked(complaintService.listMine).mockResolvedValue([complaint] as never);
    vi.mocked(complaintService.getMine).mockResolvedValue(complaint as never);
    vi.mocked(complaintService.getForAdmin).mockResolvedValue(received as never);
    vi.mocked(complaintService.receive).mockResolvedValue({ ...complaint, status: 'RECEIVED' } as never);
    vi.mocked(complaintService.process).mockResolvedValue({ ...received, status: 'PROCESSED' } as never);
    vi.mocked(complaintService.submit).mockResolvedValue(complaint as never);
  });

  it('admin filters, receives and processes a complaint with a response', async () => {
    localStorage.setItem(TOKEN_KEY, tokenWithRoles(['ADMIN']));
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <ComplaintsPage />
      </AuthProvider>,
    );

    expect(await screen.findByText('Noisy corridor')).toBeTruthy();
    expect(complaintService.listMine).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Receive complaint' }));
    expect(complaintService.receive).toHaveBeenCalledWith(1);

    await user.click(screen.getByRole('button', { name: 'Process complaint' }));
    await user.type(await screen.findByLabelText('Processing response'), 'Plumber scheduled for tomorrow.');
    await user.click(screen.getByRole('button', { name: 'Check response' }));
    await user.click(screen.getByRole('button', { name: 'Save response' }));
    expect(complaintService.process).toHaveBeenCalledWith(2, { response: 'Plumber scheduled for tomorrow.' });
  });

  it('resident submits a new complaint and views own complaints', async () => {
    localStorage.setItem(TOKEN_KEY, tokenWithRoles(['USER']));
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <ComplaintsPage />
      </AuthProvider>,
    );

    expect(await screen.findByText('Noisy corridor')).toBeTruthy();
    expect(complaintService.listForAdmin).not.toHaveBeenCalled();

    // UX-6: gửi khiếu nại mở trong Drawer.
    await user.click(screen.getByRole('button', { name: /New complaint/ }));
    await pickByLabel(user, 'Type', 'Suggestion');
    await user.type(await within(await screen.findByRole('dialog')).findByLabelText('Title'), 'More bike racks');
    await user.type(screen.getByLabelText('Content'), 'Please add racks near gate B.');
    await user.click(screen.getByRole('button', { name: 'Check before sending' }));
    await user.click(await screen.findByRole('button', { name: 'Send complaint/suggestion' }));

    expect(complaintService.submit).toHaveBeenCalledWith({
      type: 'SUGGESTION', title: 'More bike racks', content: 'Please add racks near gate B.',
    });

    await user.click(screen.getByRole('button', { name: 'View complaint' }));
    expect(complaintService.getMine).toHaveBeenCalledWith(1);
    expect(await screen.findByText('Noise every night')).toBeTruthy();
  });
});
