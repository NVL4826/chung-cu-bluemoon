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

  it('submits phone number, birth year and apartment number required by the backend', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText(/username/i), 'alice');
    await user.type(screen.getByLabelText(/password/i), 'secret123');
    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/full name/i), 'Alice Nguyen');
    await user.type(screen.getByLabelText(/phone number/i), '0901234567');
    await user.type(screen.getByLabelText(/birth year/i), '1990');
    await user.type(screen.getByLabelText(/apartment number/i), '101');
    await user.click(screen.getByRole('button', { name: 'Register' }));

    await waitFor(() => expect(authService.register).toHaveBeenCalledWith({
      username: 'alice',
      password: 'secret123',
      email: 'alice@example.com',
      name: 'Alice Nguyen',
      phoneNumber: '0901234567',
      birthYear: 1990,
      apartmentNumber: '101',
    }));
  });
});
