import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { pickByLabel } from './selectHelper';
import UserManagementPage from '../pages/UserManagementPage';
import { userService } from '../services/user.service';
import { residentService } from '../services/household.service';
import { AuthProvider } from '../context/AuthContext';
import { TOKEN_KEY } from '../services/api';

vi.mock('../services/auth.service', () => ({
  authService: {
    validateToken: vi.fn().mockResolvedValue(true),
    logout: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../services/user.service', () => ({
  userService: {
    listAll: vi.fn(),
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateRoles: vi.fn(),
    remove: vi.fn(),
    resetPassword: vi.fn(),
    sendEmail: vi.fn(),
    getByUsername: vi.fn(),
    residentAccountPreview: vi.fn(),
    createResidentAccount: vi.fn(),
    activate: vi.fn(),
    reject: vi.fn(),
    lock: vi.fn(),
    unlock: vi.fn(),
    cancel: vi.fn(),
  },
}));

vi.mock('../services/household.service', () => ({
  householdService: { listAll: vi.fn().mockResolvedValue([]) },
  residentService: { listAll: vi.fn() },
}));

const pending = {
  id: '1', username: 'pending.user', email: 'p@example.com', name: 'Pending User',
  roles: ['USER'], status: 'PENDING_ACTIVATION', source: 'SELF_REGISTERED',
  residentId: 5, residentFullName: 'Pending User', apartmentNumber: 'A101', lastLoginAt: null,
};
const active = {
  id: '2', username: 'active.user', email: 'a@example.com', name: 'Active User',
  roles: ['USER'], status: 'ACTIVE', source: 'ADMIN_CREATED', residentId: 6,
  residentFullName: 'Active User', apartmentNumber: 'A102', lastActivatedAt: '2026-12-01T09:00:00',
};
const locked = {
  id: '3', username: 'locked.user', email: 'l@example.com', name: 'Locked User',
  roles: ['USER'], status: 'LOCKED', source: 'ADMIN_CREATED', lockKind: 'ADMIN_LOCKED',
  lastActivatedAt: '2026-11-01T09:00:00',
};

describe('UserManagementPage resident-account lifecycle (FE-5)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const payload = btoa(JSON.stringify({ roles: ['SUPER_ADMIN'] })).replace(/=+$/g, '');
    localStorage.setItem(TOKEN_KEY, `header.${payload}.signature`);
    vi.mocked(userService.listAll).mockResolvedValue([pending, active, locked] as never);
    vi.mocked(userService.list).mockResolvedValue({ content: [pending, active, locked] } as never);
    vi.mocked(residentService.listAll).mockResolvedValue([
      { id: 5, fullName: 'Pending User', householdId: 1 },
    ] as never);
    vi.mocked(userService.residentAccountPreview).mockResolvedValue({
      residentId: 5, fullName: 'Pending User', dateOfBirth: '1990-01-15', gender: 'FEMALE',
      householdId: 1, householdCode: 'HH01', apartmentNumber: 'A101', residing: true,
      ageYears: 36, eligible: true, blockedReason: null,
    } as never);
    vi.mocked(userService.createResidentAccount).mockResolvedValue({
      user: active, temporaryPassword: 'TempPass1!',
    } as never);
    for (const m of ['activate', 'reject', 'lock', 'unlock', 'cancel'] as const) {
      vi.mocked(userService[m]).mockResolvedValue({ username: 'x' } as never);
    }
    vi.mocked(userService.updateRoles).mockResolvedValue(active as never);
    vi.stubGlobal('confirm', vi.fn(() => true));
  });

  it('shows account status, lock kind and last activation columns', async () => {
    render(
      <AuthProvider>
        <UserManagementPage />
      </AuthProvider>,
    );
    expect(await screen.findByText('PENDING_ACTIVATION')).toBeTruthy();
    expect(screen.getByText('ADMIN_LOCKED')).toBeTruthy();
    expect(screen.getAllByText(/2026-12-01/).length).toBeGreaterThan(0);
  });

  it('previews a resident profile then creates the account showing the temporary password once', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <UserManagementPage />
      </AuthProvider>,
    );
    await screen.findByText('PENDING_ACTIVATION');

    // UX-4: tạo tài khoản cư dân nằm ở tab Create account.
    await user.click(screen.getByRole('tab', { name: /Create account/ }));
    await user.click(await screen.findByRole('button', { name: 'Preview resident' }));
    expect(userService.residentAccountPreview).toHaveBeenCalledWith(5);
    expect(await screen.findByText(/36 years/)).toBeTruthy();

    await user.type(screen.getByLabelText('Resident account username'), 'pending.user2');
    await user.click(screen.getByRole('button', { name: 'Create resident account' }));

    expect(userService.createResidentAccount).toHaveBeenCalledWith({ residentId: 5, username: 'pending.user2' });
    expect(await screen.findByText(/TempPass1!/)).toBeTruthy();
  });

  it('activates a pending account with in-person verification evidence', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <UserManagementPage />
      </AuthProvider>,
    );
    await screen.findByText('PENDING_ACTIVATION');

    await user.click(screen.getAllByRole('button', { name: 'Activate account' })[0]);
    await user.click(screen.getByLabelText('Identity verified directly'));
    await pickByLabel(user, 'Verification method', 'By phone');
    await user.click(screen.getByRole('button', { name: 'Confirm activation' }));

    expect(userService.activate).toHaveBeenCalledWith('pending.user', {
      residentId: 5, identityVerified: true, verificationMethod: 'PHONE',
    });
  });

  it('rejects, locks and cancels with a reason dialog, and unlocks a locked account', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <UserManagementPage />
      </AuthProvider>,
    );
    await screen.findByText('PENDING_ACTIVATION');

    // UX-4: reject/lock/cancel nằm trong Dropdown thao tác của từng dòng (mở modal lý do như cũ).
    await user.click((await screen.findAllByRole('button', { name: /More actions/ }))[0]);
    await user.click(await screen.findByRole('menuitem', { name: 'Reject account' }));
    await user.type(screen.getByLabelText('Account reason'), 'Cannot verify identity');
    await user.click(screen.getByRole('button', { name: 'Confirm rejection' }));
    expect(userService.reject).toHaveBeenCalledWith('pending.user', 'Cannot verify identity');

    await user.click((await screen.findAllByRole('button', { name: /More actions/ }))[1]);
    await user.click(await screen.findByRole('menuitem', { name: 'Lock account' }));
    await user.type(screen.getByLabelText('Account reason'), 'Misuse reported');
    await user.click(screen.getByRole('button', { name: 'Confirm lock' }));
    expect(userService.lock).toHaveBeenCalledWith('active.user', 'Misuse reported');

    await user.click(screen.getByRole('button', { name: 'Unlock account' }));
    expect(userService.unlock).toHaveBeenCalledWith('locked.user');

    await user.click((await screen.findAllByRole('button', { name: /More actions/ }))[0]);
    // Dropdown cũ của dòng trước vẫn còn trong DOM (ẩn) — bấm menuitem "Cancel account" hiện tại (cuối cùng).
    const cancelItems = await screen.findAllByRole('menuitem', { name: 'Cancel account' });
    // Menu cũ vẫn trong DOM ở trạng thái leave — chọn menuitem thuộc Dropdown không leave (đang mở).
    const visibleCancel = cancelItems.find(
      (el) => !el.closest('.ant-dropdown')?.classList.contains('ant-slide-up-leave'),
    ) ?? cancelItems[0];
    fireEvent.click(visibleCancel);
    await user.type(screen.getByLabelText('Account reason'), 'Resident moved away');
    await user.click(screen.getByRole('button', { name: 'Confirm cancellation' }));
    expect(userService.cancel).toHaveBeenCalledWith('pending.user', 'Resident moved away');
  });

  it('updates roles from the row dialog', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <UserManagementPage />
      </AuthProvider>,
    );
    await screen.findByText('PENDING_ACTIVATION');

    await user.click((await screen.findAllByRole('button', { name: /More actions/ }))[1]);
    await user.click(await screen.findByRole('menuitem', { name: 'Edit roles' }));
    await user.click(screen.getByLabelText('Role ADMIN'));
    await user.click(screen.getByRole('button', { name: 'Save roles' }));

    expect(userService.updateRoles).toHaveBeenCalledWith('active.user', expect.arrayContaining(['USER', 'ADMIN']));
  });

  it('shows a placeholder instead of an empty resident dropdown when no residents exist', async () => {
    vi.mocked(residentService.listAll).mockResolvedValue([] as never);
    render(
      <AuthProvider>
        <UserManagementPage />
      </AuthProvider>,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole('tab', { name: /Create account/ }));
    expect(await screen.findByText('No residents available')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Preview resident' })).toHaveProperty('disabled', true);
  });

  it('junior admin is not offered administrator roles in the create form', async () => {
    const payload = btoa(JSON.stringify({ roles: ['ADMIN'] })).replace(/=+$/g, '');
    localStorage.setItem(TOKEN_KEY, `header.${payload}.signature`);
    render(
      <AuthProvider>
        <UserManagementPage />
      </AuthProvider>,
    );
    await screen.findByText('PENDING_ACTIVATION');

    // UX-4: form tạo nằm ở tab Create account — mở tab rồi mới kiểm checkbox vai trò.
    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: /Create account/ }));
    // Phân tầng: ADMIN thường chỉ cấp được USER; SUPER_ADMIN chỉ root mới thấy.
    expect(screen.queryByLabelText('SUPER_ADMIN')).toBeNull();
    expect(screen.queryByLabelText('ADMIN')).toBeNull();
    expect(screen.getByLabelText('USER')).toBeTruthy();
  });
});
