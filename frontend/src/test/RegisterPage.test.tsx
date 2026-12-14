import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import RegisterPage from '../pages/RegisterPage';
import { authService } from '../services/auth.service';

vi.mock('../services/auth.service', () => ({
  authService: { register: vi.fn(), validateToken: vi.fn().mockResolvedValue(true) },
}));

describe('RegisterPage (FE-1, UC021)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authService.register).mockResolvedValue({ message: 'ok', token: null });
  });

  async function fill(user: ReturnType<typeof userEvent.setup>, opts: { email?: string; confirm?: string } = {}) {
    await user.type(screen.getByLabelText(/username/i), 'alice');
    await user.type(screen.getByLabelText('Password', { exact: true }), 'secret1234567890');
    await user.type(screen.getByLabelText(/confirm password/i), opts.confirm ?? 'secret1234567890');
    if (opts.email !== undefined) {
      if (opts.email) await user.type(screen.getByLabelText(/email/i), opts.email);
    } else {
      await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    }
    await user.type(screen.getByLabelText(/full name/i), 'Alice Nguyen');
    await user.type(screen.getByLabelText(/phone number/i), '0901234567');
    await user.type(screen.getByLabelText(/birth year/i), '1990');
    await user.type(screen.getByLabelText(/apartment number/i), '101');
  }

  it('submits phone number, birth year and apartment number required by the backend', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );

    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Register' }));

    await waitFor(() => expect(authService.register).toHaveBeenCalledWith({
      username: 'alice',
      password: 'secret1234567890',
      email: 'alice@example.com',
      name: 'Alice Nguyen',
      phoneNumber: '0901234567',
      birthYear: 1990,
      apartmentNumber: '101',
    }));
  });

  it('allows leaving the optional email blank', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );
    await fill(user, { email: '' });
    await user.click(screen.getByRole('button', { name: 'Register' }));
    await waitFor(() => expect(authService.register).toHaveBeenCalledWith(expect.objectContaining({ email: '' })));
  });

  it('blocks a mismatched password confirmation at the field', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );
    await fill(user, { confirm: 'different123456' });
    await user.click(screen.getByRole('button', { name: 'Register' }));
    expect(await screen.findByText(/confirmation does not match/i)).toBeTruthy();
    expect(authService.register).not.toHaveBeenCalled();
  });

  it('does not open a session after registering (awaits activation)', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.register).mockResolvedValue({ message: 'ok', token: 'should-be-ignored' });
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Register' }));
    await waitFor(() => expect(authService.register).toHaveBeenCalled());
    expect(localStorage.getItem('auth_token')).toBeNull();
  });
});
