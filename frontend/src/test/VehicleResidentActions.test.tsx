import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import VehiclePage from '../pages/VehiclePage';
import { AuthProvider } from '../context/AuthContext';
import { parkingSlotService, vehicleService } from '../services/vehicle.service';
import { TOKEN_KEY } from '../services/api';
import { AxiosError } from 'axios';

vi.mock('../services/auth.service', () => ({
  authService: {
    validateToken: vi.fn().mockResolvedValue(true),
    logout: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../services/vehicle.service', () => ({
  vehicleService: {
    list: vi.fn(),
    listAll: vi.fn(),
    search: vi.fn(),
    searchMine: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    verify: vi.fn(),
    stopSending: vi.fn(),
    cancelRegistration: vi.fn(),
    assignSlot: vi.fn(),
    unassignSlot: vi.fn(),
    registerByResident: vi.fn(),
    residentUpdate: vi.fn(),
    residentCancel: vi.fn(),
    residentStopSending: vi.fn(),
    residentAssignSlot: vi.fn(),
    residentUnassignSlot: vi.fn(),
  },
  parkingSlotService: { listFree: vi.fn() },
}));

vi.mock('../services/household.service', () => ({
  householdService: { listAll: vi.fn().mockResolvedValue([]) },
}));

function residentToken() {
  const payload = btoa(JSON.stringify({ roles: ['USER'] })).replace(/=+$/g, '');
  localStorage.setItem(TOKEN_KEY, `header.${payload}.signature`);
}

const pending = {
  id: 1, householdId: 9, licensePlate: '29A-11111', type: 'MOTORBIKE',
  registeredDate: '2026-12-01', isActive: false, status: 'PENDING_VERIFICATION', version: 2,
};
const sending = {
  id: 2, householdId: 9, licensePlate: '30B-22222', type: 'CAR',
  registeredDate: '2026-12-02', isActive: true, status: 'SENDING', version: 3,
};
const sendingWithSlot = {
  ...sending, id: 4, licensePlate: '32D-44444', parkingSlotId: 6, parkingSlotCode: 'A06',
};

function renderPage() {
  return render(
    <AuthProvider>
      <VehiclePage />
    </AuthProvider>,
  );
}

describe('VehiclePage resident self-service (FE-6, UC047/048)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    residentToken();
    vi.mocked(vehicleService.searchMine).mockResolvedValue([pending, sending, sendingWithSlot] as never);
    vi.mocked(vehicleService.registerByResident).mockResolvedValue({
      ...pending, id: 3,
    } as never);
    vi.mocked(vehicleService.residentUpdate).mockResolvedValue(pending as never);
    vi.mocked(vehicleService.residentCancel).mockResolvedValue(pending as never);
    vi.mocked(vehicleService.residentStopSending).mockResolvedValue(sending as never);
    vi.mocked(vehicleService.residentAssignSlot).mockResolvedValue(sending as never);
    vi.mocked(vehicleService.residentUnassignSlot).mockResolvedValue(sending as never);
    vi.mocked(parkingSlotService.listFree).mockResolvedValue([{ id: 7, code: 'A07', area: 'Zone A' }] as never);
  });

  it('registers a vehicle for own household and confirms the plate-history warning', async () => {
    const plateError = new AxiosError('PLATE_HISTORY_WARNING: plate was deregistered before', '400',
      { headers: {} } as never, {},
      {
        status: 400, statusText: 'Bad Request',
        data: { message: 'PLATE_HISTORY_WARNING: plate was deregistered before' },
        headers: {}, config: { headers: {} },
      } as never);
    vi.mocked(vehicleService.registerByResident)
      .mockRejectedValueOnce(plateError)
      .mockResolvedValue({ ...pending, id: 3 } as never);
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('29A-11111')).toBeTruthy();
    // UX-4: đăng ký xe của cư dân mở trong Drawer. Nhãn 'License plate' còn ở ô lọc nên truy vấn trong dialog.
    await user.click(screen.getByRole('button', { name: /Register a new vehicle/ }));
    await user.type(await within(screen.getByRole('dialog')).findByLabelText('License plate'), '29A-99999');
    await user.click(screen.getByRole('button', { name: 'Register my vehicle' }));
    expect(vehicleService.registerByResident).toHaveBeenCalledWith(
      expect.objectContaining({ householdId: 9, licensePlate: '29A-99999' }),
    );

    expect(await screen.findByText(/previously used by a vehicle/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Still register this plate' }));
    expect(vehicleService.registerByResident).toHaveBeenLastCalledWith(
      expect.objectContaining({ licensePlate: '29A-99999', confirmPlateHistory: true }),
    );
  });

  it('edits a pending registration sending its version', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('29A-11111');

    await user.click(screen.getByRole('button', { name: 'Edit my vehicle' }));
    const plate = await within(screen.getByRole('dialog')).findByLabelText('License plate');
    await user.clear(plate);
    await user.type(plate, '29A-11112');
    await user.click(screen.getByRole('button', { name: 'Save my vehicle' }));

    expect(vehicleService.residentUpdate).toHaveBeenCalledWith(1, expect.objectContaining({
      householdId: 9, licensePlate: '29A-11112', version: 2,
    }));
  });

  it('cancels a pending registration and stops a sending vehicle with reasons', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('29A-11111');

    // UX-4: huỷ đăng ký nằm trong Dropdown của dòng PENDING_VERIFICATION.
    await user.click((await screen.findAllByRole('button', { name: /More actions/ }))[0]);
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel my registration' }));
    await user.type(screen.getByLabelText('Cancellation reason'), 'Sold the bike');
    await user.click(screen.getByRole('button', { name: 'Confirm cancellation' }));
    expect(vehicleService.residentCancel).toHaveBeenCalledWith(1, { reason: 'Sold the bike' });

    // Mock vẫn trả dòng PENDING sau reload nên Dropdown dừng gửi là cái thứ hai.
    await user.click((await screen.findAllByRole('button', { name: /More actions/ }))[1]);
    await user.click(await screen.findByRole('menuitem', { name: 'Stop sending' }));
    await user.type(screen.getByLabelText('Stop reason'), 'Moving away');
    await user.click(screen.getByRole('button', { name: 'Confirm stop sending' }));
    expect(vehicleService.residentStopSending).toHaveBeenCalledWith(2, { reason: 'Moving away' });
  });

  it('assigns a free parking slot from the list and releases it after confirmation', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('30B-22222');

    // Dòng SENDING thứ hai (30B-22222) là Dropdown thứ hai (dòng đầu đã đổi trạng thái trong mock vẫn giữ nguyên dữ liệu).
    await user.click((await screen.findAllByRole('button', { name: /More actions/ }))[1]);
    await user.click(await screen.findByRole('menuitem', { name: 'Assign parking slot' }));
    const { pickByLabel } = await import('./selectHelper');
    await pickByLabel(user, 'Parking slot', 'A07 - Zone A');
    await user.click(screen.getByRole('button', { name: 'Confirm assign slot' }));
    expect(vehicleService.residentAssignSlot).toHaveBeenCalledWith(2, 7);

    await user.click((await screen.findAllByRole('button', { name: /More actions/ }))[2]);
    await user.click(await screen.findByRole('menuitem', { name: 'Release parking slot' }));
    await user.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: 'Release parking slot' }));
    expect(vehicleService.residentUnassignSlot).toHaveBeenCalledWith(4);
  });
});
