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
    vi.mocked(userService.list).mockResolvedValue({ content: [pending, active, locked], totalElements: 3, totalPages: 1, number: 0, size: 10 } as never);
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

  it('shows translated status and lock columns, with activation time in the detail drawer', async () => {
    render(
      <AuthProvider>
        <UserManagementPage />
      </AuthProvider>,
    );
    expect(await screen.findByText('Pending activation')).toBeTruthy();
    expect(screen.getByText('Locked by management')).toBeTruthy();
    // USER-12: thời điểm kích hoạt chuyển vào chi tiết tài khoản.
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: 'Details' })[1]);
    expect((await screen.findAllByText(/2026-12-01/)).length).toBeGreaterThan(0);
  });

  it('previews a resident profile then creates the account showing the temporary password once', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <UserManagementPage />
      </AuthProvider>,
    );
    await screen.findByText('Pending activation');

    // USER-02: chọn hồ sơ (mặc định hồ sơ đầu) là xem trước hiện ngay, không bấm nút trung gian.
    await user.click(screen.getByRole('tab', { name: /Create account/ }));
    expect(await screen.findByText(/36 years/)).toBeTruthy();
    expect(userService.residentAccountPreview).toHaveBeenCalledWith(5);

    await user.type(screen.getByLabelText('Resident account username'), 'pending.user2');
    await user.click(screen.getByRole('button', { name: 'Create resident account' }));

    expect(userService.createResidentAccount).toHaveBeenCalledWith({ residentId: 5, username: 'pending.user2' });
    // USER-03: mật khẩu tạm hiện trong Modal bàn giao một lần, đóng bằng nút xác nhận đã bàn giao.
    expect(await screen.findByText(/TempPass1!/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'I have recorded and handed it over' }));
  });

  it('activates a pending account with in-person verification evidence', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <UserManagementPage />
      </AuthProvider>,
    );
    await screen.findByText('Pending activation');

    await user.click(screen.getAllByRole('button', { name: 'Activate account' })[0]);
    await pickByLabel(user, 'Resident profile for activation', 'Pending User');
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
    await screen.findByText('Pending activation');

    // reject/lock/cancel nằm trong Dropdown thao tác của từng dòng (mở modal lý do như cũ).
    await user.click((await screen.findAllByRole('button', { name: /More actions/ }))[0]);
    await user.click(await screen.findByRole('menuitem', { name: 'Reject account' }));
    await user.type(await screen.findByLabelText('Rejection reason'), 'Cannot verify identity');
    await user.click(screen.getByRole('button', { name: 'Confirm rejection' }));
    expect(userService.reject).toHaveBeenCalledWith('pending.user', 'Cannot verify identity');

    await user.click((await screen.findAllByRole('button', { name: /More actions/ }))[1]);
    await user.click(await screen.findByRole('menuitem', { name: 'Lock account' }));
    await user.type(await screen.findByLabelText('Lock reason'), 'Misuse reported');
    await user.click(screen.getByRole('button', { name: 'Confirm lock' }));
    expect(userService.lock).toHaveBeenCalledWith('active.user', 'Misuse reported');

    // USER-07: mở khóa qua Modal xác nhận.
    await user.click(screen.getByRole('button', { name: 'Unlock account' }));
    const unlockButtons = await screen.findAllByRole('button', { name: 'Unlock account' });
    await user.click(unlockButtons[unlockButtons.length - 1]);
    expect(userService.unlock).toHaveBeenCalledWith('locked.user');

    // USER-05: tài khoản chờ kích hoạt không còn mục Hủy — hủy áp cho tài khoản đang hoạt động tại dòng active.
    await user.click((await screen.findAllByRole('button', { name: /More actions/ }))[1]);
    const cancelItems = await screen.findAllByRole('menuitem', { name: 'Cancel account' });
    const visibleCancel = cancelItems.find(
      (el) => !el.closest('.ant-dropdown')?.classList.contains('ant-slide-up-leave'),
    ) ?? cancelItems[0];
    fireEvent.click(visibleCancel);
    // USER-06: lý do hủy là tùy chọn — bấm xác nhận không cần nhập vẫn được phép gọi cancel không lý do ở test này thì nhập để kiểm tra truyền tải.
    await user.type(await screen.findByLabelText(/Cancellation reason/), 'Resident moved away');
    await user.click(screen.getByRole('button', { name: 'Confirm cancellation' }));
    expect(userService.cancel).toHaveBeenCalledWith('active.user', 'Resident moved away');
  });

  it('updates roles from the row dialog', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <UserManagementPage />
      </AuthProvider>,
    );
    await screen.findByText('Pending activation');

    await user.click((await screen.findAllByRole('button', { name: /More actions/ }))[1]);
    await user.click(await screen.findByRole('menuitem', { name: 'Edit roles' }));
    await user.click(screen.getByLabelText('Admin'));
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
    expect(screen.getByRole('button', { name: 'Create resident account' })).toHaveProperty('disabled', true);
  });

  it('junior admin is not offered administrator roles in the edit-roles dialog', async () => {
    const payload = btoa(JSON.stringify({ roles: ['ADMIN'] })).replace(/=+$/g, '');
    localStorage.setItem(TOKEN_KEY, `header.${payload}.signature`);
    render(
      <AuthProvider>
        <UserManagementPage />
      </AuthProvider>,
    );
    await screen.findByText('Pending activation');

    const user = userEvent.setup();
    await user.click((await screen.findAllByRole('button', { name: /More actions/ }))[1]);
    await user.click(await screen.findByRole('menuitem', { name: 'Edit roles' }));
    // Phân tầng: ADMIN thường chỉ cấp được USER; vai trò quản trị chỉ root mới thấy.
    expect(screen.queryByLabelText('Super admin')).toBeNull();
    expect(screen.queryByLabelText('Admin')).toBeNull();
    expect(screen.getByLabelText('Resident user')).toBeTruthy();
  });
});
