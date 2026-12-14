import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import ProfilePage from '../pages/ProfilePage';
import { AuthProvider } from '../context/AuthContext';
import { authService } from '../services/auth.service';
import { TOKEN_KEY } from '../services/api';

vi.mock('../services/auth.service', () => ({
  authService: {
    login: vi.fn(),
    logout: vi.fn().mockResolvedValue(undefined),
    validateToken: vi.fn().mockResolvedValue(true),
    getMe: vi.fn(),
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
  },
}));

describe('ProfilePage (UC022/023)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('auth_username', 'an.nguyen');
    vi.mocked(authService.getMe).mockResolvedValue({
      id: '7', username: 'an.nguyen', email: 'old@example.com', name: 'An Nguyen',
      roles: ['USER'], phoneNumber: '0901000000', version: 3, status: 'ACTIVE',
    } as never);
    vi.mocked(authService.updateProfile).mockResolvedValue({
      id: '7', username: 'an.nguyen', email: 'new@example.com', name: 'An Nguyen',
      roles: ['USER'], phoneNumber: '0902000000', version: 4, status: 'ACTIVE',
    } as never);
    vi.mocked(authService.changePassword).mockResolvedValue({ message: 'ok', token: 'new-token' } as never);
  });

  it('loads own profile and sends phone/email with current password and version', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<MemoryRouter><ProfilePage /></MemoryRouter>);
    void unmount;

    const phone = await screen.findByLabelText('Phone number');
    expect(phone).toHaveValue('0901000000');
    expect(screen.getByLabelText('Email')).toHaveValue('old@example.com');

    await user.clear(phone);
    await user.type(phone, '0902000000');
    const email = screen.getByLabelText('Email');
    await user.clear(email);
    await user.type(email, 'new@example.com');
    await user.type(screen.getByLabelText('Your current password'), 'secret1');
    await user.click(screen.getByRole('button', { name: 'Save contact details' }));

    expect(authService.updateProfile).toHaveBeenCalledWith({
      phoneNumber: '0902000000', email: 'new@example.com', currentPassword: 'secret1', version: 3,
    });
  });

  it('blocks a password change when the confirmation does not match', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<MemoryRouter><ProfilePage /></MemoryRouter>);
    void unmount;
    await screen.findByLabelText('Phone number');

    // UX-6: form đổi mật khẩu ở tab riêng.
    await user.click(screen.getByRole('tab', { name: /Change password/ }));
    await user.type(screen.getByLabelText('Current password'), 'secret1');
    await user.type(screen.getByLabelText('New password'), 'brandNewPassword123');
    await user.type(screen.getByLabelText('Confirm new password'), 'different123456');
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByText(/confirmation does not match/i)).toBeTruthy();
    expect(authService.changePassword).not.toHaveBeenCalled();
  });

  it('changes password sending the confirmation', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<MemoryRouter><ProfilePage /></MemoryRouter>);
    void unmount;
    await screen.findByLabelText('Phone number');

    // UX-6: form đổi mật khẩu ở tab riêng.
    await user.click(screen.getByRole('tab', { name: /Change password/ }));
    await user.type(screen.getByLabelText('Current password'), 'secret1');
    await user.type(screen.getByLabelText('New password'), 'brandNewPassword123');
    await user.type(screen.getByLabelText('Confirm new password'), 'brandNewPassword123');
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    expect(authService.changePassword).toHaveBeenCalledWith({
      currentPassword: 'secret1', newPassword: 'brandNewPassword123', confirmNewPassword: 'brandNewPassword123',
    });
  });

  it('restricted session: skips profile loading (would 403), shows the must-change notice, and saves the new token after changing password', async () => {
    const payload = btoa(JSON.stringify({ roles: ['SUPER_ADMIN'], restricted: true })).replace(/=+$/g, '');
    localStorage.setItem(TOKEN_KEY, `header.${payload}.signature`);
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AuthProvider>
          <ProfilePage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/must change your password before continuing/i)).toBeTruthy();
    expect(authService.getMe).not.toHaveBeenCalled();

    await user.click(screen.getByRole('tab', { name: /Change password/ }));
    await user.type(screen.getByLabelText('Current password'), 'bootstrap-secret');
    await user.type(screen.getByLabelText('New password'), 'brandNewPassword123');
    await user.type(screen.getByLabelText('Confirm new password'), 'brandNewPassword123');
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    expect(authService.changePassword).toHaveBeenCalledWith({
      currentPassword: 'bootstrap-secret', newPassword: 'brandNewPassword123', confirmNewPassword: 'brandNewPassword123',
    });
    // Token mới (không hạn chế) được lưu qua login() để phiên không bị văng.
    await waitFor(() => expect(localStorage.getItem(TOKEN_KEY)).toBe('new-token'));
  });
});
