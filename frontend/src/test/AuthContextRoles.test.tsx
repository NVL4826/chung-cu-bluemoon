import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { TOKEN_KEY } from '../services/api';

vi.mock('../services/auth.service', () => ({
  authService: {
    validateToken: vi.fn().mockResolvedValue(true),
    logout: vi.fn().mockResolvedValue(undefined),
  },
}));

function tokenWithRoles(roles: string[], restricted = false): string {
  const payload = btoa(JSON.stringify({ sub: 'someone', roles, restricted })).replace(/=+$/g, '');
  return `header.${payload}.signature`;
}

function Probe() {
  const { roles, isAdmin, isSuperAdmin, mustChangePassword, login } = useAuth();
  return (
    <div>
      <span data-testid="roles">{roles.join(',')}</span>
      <span data-testid="admin">{String(isAdmin)}</span>
      <span data-testid="super">{String(isSuperAdmin)}</span>
      <span data-testid="mustchange">{String(mustChangePassword)}</span>
      <button type="button" onClick={() => login('someone', tokenWithRoles(['ADMIN']))}>Sign in admin</button>
      <button type="button" onClick={() => login('someone', tokenWithRoles(['SUPER_ADMIN']))}>Sign in super</button>
      <button type="button" onClick={() => login('someone', tokenWithRoles(['SUPER_ADMIN'], true))}>Sign in restricted</button>
    </div>
  );
}

describe('AuthContext roles (FE-6)', () => {
  it('exposes roles decoded from the stored JWT and refreshes them on login', async () => {
    localStorage.clear();
    localStorage.setItem(TOKEN_KEY, tokenWithRoles(['USER']));
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    expect(screen.getByTestId('roles')).toHaveTextContent('USER');
    expect(screen.getByTestId('admin')).toHaveTextContent('false');
    expect(screen.getByTestId('super')).toHaveTextContent('false');

    await user.click(screen.getByRole('button', { name: 'Sign in admin' }));
    expect(screen.getByTestId('roles')).toHaveTextContent('ADMIN');
    expect(screen.getByTestId('admin')).toHaveTextContent('true');
    expect(screen.getByTestId('super')).toHaveTextContent('false');

    await user.click(screen.getByRole('button', { name: 'Sign in super' }));
    expect(screen.getByTestId('roles')).toHaveTextContent('SUPER_ADMIN');
    expect(screen.getByTestId('admin')).toHaveTextContent('true');
    expect(screen.getByTestId('super')).toHaveTextContent('true');
    expect(screen.getByTestId('mustchange')).toHaveTextContent('false');

    await user.click(screen.getByRole('button', { name: 'Sign in restricted' }));
    expect(screen.getByTestId('mustchange')).toHaveTextContent('true');
  });

  it('exposes mustChangePassword from the stored restricted token (bootstrap first login)', () => {
    localStorage.clear();
    localStorage.setItem(TOKEN_KEY, tokenWithRoles(['SUPER_ADMIN'], true));
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    expect(screen.getByTestId('mustchange')).toHaveTextContent('true');
    expect(screen.getByTestId('super')).toHaveTextContent('true');
  });

  it('has no roles when unauthenticated or the token is malformed', () => {
    localStorage.clear();
    localStorage.setItem(TOKEN_KEY, 'not-a-jwt');
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    expect(screen.getByTestId('roles')).toHaveTextContent('');
    expect(screen.getByTestId('admin')).toHaveTextContent('false');
    expect(screen.getByTestId('mustchange')).toHaveTextContent('false');
  });
});
