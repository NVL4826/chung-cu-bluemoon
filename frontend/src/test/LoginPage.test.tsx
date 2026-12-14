import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import LoginPage from '../pages/LoginPage';
import { authService } from '../services/auth.service';

vi.mock('../services/auth.service', () => ({
  authService: {
    login: vi.fn(),
    validateToken: vi.fn().mockResolvedValue(true),
  },
}));

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders username and password fields', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText(/username/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
  });

  it('submits the form and calls the login service', async () => {
    vi.mocked(authService.login).mockResolvedValue({ message: 'ok', token: 'abc' });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByLabelText(/username/i), 'alice');
    await userEvent.type(screen.getByLabelText(/password/i), 'secret');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() =>
      expect(authService.login).toHaveBeenCalledWith({ username: 'alice', password: 'secret' }),
    );
  });

  function tokenWithRestricted(restricted: boolean): string {
    const payload = btoa(JSON.stringify({ roles: ['SUPER_ADMIN'], restricted })).replace(/=+$/g, '');
    return `header.${payload}.signature`;
  }

  function renderWithRoutes() {
    return render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={<div>DashboardHere</div>} />
          <Route path="/invoices" element={<div>InvoicesHere</div>} />
          <Route path="/profile" element={<div>ProfileHere</div>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('navigates restricted (must-change-password) sessions straight to /profile', async () => {
    vi.mocked(authService.login).mockResolvedValue({ message: 'ok', token: tokenWithRestricted(true) });
    renderWithRoutes();

    await userEvent.type(screen.getByLabelText(/username/i), 'root.admin');
    await userEvent.type(screen.getByLabelText(/password/i), 'bootstrap-secret');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('ProfileHere')).toBeTruthy();
    expect(screen.queryByText('DashboardHere')).toBeNull();
  });

  it('navigates resident (USER) sessions to /invoices, not via /dashboard', async () => {
    const payload = btoa(JSON.stringify({ roles: ['USER'] })).replace(/=+$/g, '');
    vi.mocked(authService.login).mockResolvedValue({ message: 'ok', token: `header.${payload}.signature` });
    renderWithRoutes();
    await userEvent.type(screen.getByLabelText(/username/i), 'alice');
    await userEvent.type(screen.getByLabelText(/password/i), 'secret1234567890');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('InvoicesHere')).toBeTruthy();
    expect(screen.queryByText('DashboardHere')).toBeNull();
  });

  it('navigates normal admin sessions to /dashboard as before', async () => {
    vi.mocked(authService.login).mockResolvedValue({ message: 'ok', token: tokenWithRestricted(false) });
    renderWithRoutes();

    await userEvent.type(screen.getByLabelText(/username/i), 'alice');
    await userEvent.type(screen.getByLabelText(/password/i), 'secret');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('DashboardHere')).toBeTruthy();
  });
});
