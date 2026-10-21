import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { vi } from 'vitest';

vi.mock('../services/auth.service', () => ({
  authService: {
    validateToken: vi.fn().mockResolvedValue(true),
  },
}));

function Probe() {
  const { token } = useAuth();
  return <span data-testid="auth">{String(token !== null)}</span>;
}

describe('AuthContext', () => {
  it('is unauthenticated by default', () => {
    localStorage.clear();
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    expect(screen.getByTestId('auth')).toHaveTextContent('false');
  });

  it('falls back to the default context value outside a provider', () => {
    localStorage.clear();
    render(<Probe />);
    expect(screen.getByTestId('auth')).toHaveTextContent('false');
  });
});
