import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import Layout from '../components/Layout';
import { AuthProvider } from '../context/AuthContext';
import { TOKEN_KEY } from '../services/api';

vi.mock('../services/auth.service', () => ({
  authService: {
    validateToken: vi.fn().mockResolvedValue(true),
    logout: vi.fn().mockResolvedValue(undefined),
  },
}));

function tokenWithRoles(roles: string[]): string {
  const payload = btoa(JSON.stringify({ roles })).replace(/=+$/g, '');
  return `header.${payload}.signature`;
}

function renderLayout(path = '/') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Layout />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('Layout role-based menu (FE-6)', () => {
  it('resident sees self-service links incl. own billing, no admin menus', () => {
    localStorage.clear();
    localStorage.setItem(TOKEN_KEY, tokenWithRoles(['USER']));
    renderLayout();

    expect(screen.getByRole('link', { name: 'Resident Donations' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Vehicles' })).toBeTruthy();
    // Phần đóng tiền của cư dân: hóa đơn của hộ mình + phí phương tiện của mình.
    expect(screen.getByRole('link', { name: 'Invoices' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Vehicle Fees' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Complaints' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Profile' })).toBeTruthy();
    for (const label of ['Dashboard', 'Users', 'Households', 'Fee Batches', 'History', 'Fee & Parking Statistics', 'Parking Slots', 'Vehicle Fee Configs', 'Utility Bills']) {
      expect(screen.queryByRole('link', { name: label })).toBeNull();
    }
  });

  it('restricted session sees only the Profile link (plus Log out)', () => {
    localStorage.clear();
    const payload = btoa(JSON.stringify({ roles: ['SUPER_ADMIN'], restricted: true })).replace(/=+$/g, '');
    localStorage.setItem(TOKEN_KEY, `header.${payload}.signature`);
    renderLayout();

    expect(screen.getByRole('link', { name: 'Profile' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy();
    for (const label of ['Dashboard', 'Vehicles', 'Users', 'Households', 'Complaints']) {
      expect(screen.queryByRole('link', { name: label })).toBeNull();
    }
  });

  it('UX-1: admin sidebar is grouped by area and header shows breadcrumb, account and logout', () => {
    localStorage.clear();
    localStorage.setItem(TOKEN_KEY, tokenWithRoles(['ADMIN']));
    localStorage.setItem('auth_username', 'root.admin@example.com');
    renderLayout('/households');

    for (const group of ['Overview', 'Residents', 'Billing', 'Vehicles', 'Donations', 'Statistics', 'System']) {
      // Nhãn nhóm có thể trùng tên link con (Vehicles/Donations) nên dùng getAllByText.
      expect(screen.getAllByText(group).length).toBeGreaterThanOrEqual(1);
    }
    // Breadcrumb ở header: nhóm > trang hiện tại (Households cũng là link menu).
    expect(screen.getAllByText('Households').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('root.admin@example.com')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy();
  });

  it('UX-1: resident sees no empty admin groups, only own groups', () => {
    localStorage.clear();
    localStorage.setItem(TOKEN_KEY, tokenWithRoles(['USER']));
    renderLayout('/profile');

    for (const group of ['Billing', 'Vehicles', 'Donations', 'Operations', 'System']) {
      expect(screen.getAllByText(group).length).toBeGreaterThanOrEqual(1);
    }
    expect(screen.queryByText('Statistics')).toBeNull();
    expect(screen.queryByText('Overview')).toBeNull();
  });

  it('admin sees the management menus', () => {
    localStorage.clear();
    localStorage.setItem(TOKEN_KEY, tokenWithRoles(['ADMIN']));
    renderLayout();

    for (const label of ['Dashboard', 'Users', 'Households', 'Fee Batches', 'Invoices', 'History', 'Fee & Parking Statistics', 'Parking Slots', 'Complaints', 'Notifications', 'Profile']) {
      expect(screen.getByRole('link', { name: label })).toBeTruthy();
    }
  });
});
