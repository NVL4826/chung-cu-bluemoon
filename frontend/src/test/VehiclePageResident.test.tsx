import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import VehiclePage from '../pages/VehiclePage';
import { parkingSlotService, vehicleService } from '../services/vehicle.service';
import { householdService } from '../services/household.service';
import { TOKEN_KEY } from '../services/api';
import { AuthProvider } from '../context/AuthContext';

vi.mock('../services/auth.service', () => ({
  authService: {
    validateToken: vi.fn().mockResolvedValue(true),
    logout: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../services/vehicle.service', () => ({
  vehicleService: {
    list: vi.fn(),
    search: vi.fn(),
    searchMine: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    verify: vi.fn(),
    stopSending: vi.fn(),
    cancelRegistration: vi.fn(),
    assignSlot: vi.fn(),
    unassignSlot: vi.fn(),
  },
  parkingSlotService: { listFree: vi.fn() },
}));

vi.mock('../services/household.service', () => ({
  householdService: { listAll: vi.fn() },
}));

function tokenWithRoles(roles: string[]): string {
  const payload = btoa(JSON.stringify({ roles })).replace(/=+$/g, '');
  return `header.${payload}.signature`;
}

describe('VehiclePage resident mode (UC046)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(vehicleService.searchMine).mockResolvedValue([
      {
        id: 1, householdId: 9, licensePlate: '29A-11111', type: 'CAR',
        registeredDate: '2026-01-01', isActive: true, status: 'SENDING',
      },
    ] as never);
    vi.mocked(vehicleService.list).mockResolvedValue({ content: [] } as never);
    vi.mocked(vehicleService.search).mockResolvedValue([] as never);
    vi.mocked(parkingSlotService.listFree).mockResolvedValue([]);
    vi.mocked(householdService.listAll).mockResolvedValue([]);
  });

  it('resident sees only own-household vehicles via my-search, without the admin form', async () => {
    localStorage.setItem(TOKEN_KEY, tokenWithRoles(['USER']));
    render(
      <AuthProvider>
        <VehiclePage />
      </AuthProvider>,
    );

    expect(await screen.findByText('My household vehicles')).toBeTruthy();
    expect(vehicleService.searchMine).toHaveBeenCalled();
    expect(vehicleService.list).not.toHaveBeenCalled();
    expect(await screen.findByText('29A-11111')).toBeTruthy();
    expect(screen.queryByText('Register vehicle')).toBeNull();
  });

  it('admin keeps the management page without the removed Toggle active action (FE-1)', async () => {
    vi.mocked(vehicleService.search).mockResolvedValue([{
      id: 2, householdId: 9, licensePlate: '30B-22222', type: 'CAR',
      registeredDate: '2026-01-02', isActive: true, status: 'SENDING',
    }] as never);
    localStorage.setItem(TOKEN_KEY, tokenWithRoles(['ADMIN']));
    render(
      <AuthProvider>
        <VehiclePage />
      </AuthProvider>,
    );

    // UX-4: tiêu đề trang + nút New vehicle mở Drawer đăng ký (Drawer đóng thì không có trong DOM).
    expect(await screen.findByText('Vehicles')).toBeTruthy();
    await screen.findByRole('button', { name: /new vehicle/i });
    expect(vehicleService.search).toHaveBeenCalled();
    expect(vehicleService.list).not.toHaveBeenCalled();
    expect(await screen.findByText('30B-22222')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Toggle active' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });
});
