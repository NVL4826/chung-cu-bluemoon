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

function tokenWithRoles(roles: string[]): string {
  const payload = btoa(JSON.stringify({ sub: 'someone', roles })).replace(/=+$/g, '');
  return `header.${payload}.signature`;
}

function Probe() {
  const { roles, isAdmin, login } = useAuth();
  return (
    <div>
      <span data-testid="roles">{roles.join(',')}</span>
      <span data-testid="admin">{String(isAdmin)}</span>
      <button type="button" onClick={() => login('someone', tokenWithRoles(['ADMIN']))}>Sign in admin</button>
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

    await user.click(screen.getByRole('button', { name: 'Sign in admin' }));
    expect(screen.getByTestId('roles')).toHaveTextContent('ADMIN');
    expect(screen.getByTestId('admin')).toHaveTextContent('true');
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
  });
});
