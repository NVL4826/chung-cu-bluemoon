import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import PrivateRoute from '../components/PrivateRoute';
import { AuthProvider } from '../context/AuthContext';
import { TOKEN_KEY } from '../services/api';

vi.mock('../services/auth.service', () => ({
  authService: {
    validateToken: vi.fn().mockResolvedValue(true),
    logout: vi.fn().mockResolvedValue(undefined),
  },
}));

function tokenWithClaims(claims: Record<string, unknown>): string {
  const payload = btoa(JSON.stringify(claims)).replace(/=+$/g, '');
  return `header.${payload}.signature`;
}

function renderApp(startPath: string) {
  return render(
    <MemoryRouter initialEntries={[startPath]}>
      <AuthProvider>
        <Routes>
          <Route element={<PrivateRoute><Outlet /></PrivateRoute>}>
            <Route path="/dashboard" element={<div>DashboardHere</div>} />
            <Route path="/profile" element={<div>ProfileHere</div>} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('PrivateRoute restricted session (FE: bootstrap first login)', () => {
  it('redirects a restricted session from any page to /profile', async () => {
    localStorage.clear();
    localStorage.setItem(TOKEN_KEY, tokenWithClaims({ roles: ['SUPER_ADMIN'], restricted: true }));
    renderApp('/dashboard');
    expect(await screen.findByText('ProfileHere')).toBeTruthy();
    expect(screen.queryByText('DashboardHere')).toBeNull();
  });

  it('lets a restricted session stay on /profile', async () => {
    localStorage.clear();
    localStorage.setItem(TOKEN_KEY, tokenWithClaims({ roles: ['SUPER_ADMIN'], restricted: true }));
    renderApp('/profile');
    expect(await screen.findByText('ProfileHere')).toBeTruthy();
  });

  it('does not redirect a normal session', async () => {
    localStorage.clear();
    localStorage.setItem(TOKEN_KEY, tokenWithClaims({ roles: ['SUPER_ADMIN'], restricted: false }));
    renderApp('/dashboard');
    expect(await screen.findByText('DashboardHere')).toBeTruthy();
  });
});
