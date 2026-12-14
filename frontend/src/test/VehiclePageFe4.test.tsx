import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { pickByLabel } from './selectHelper';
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
    list: vi.fn(), listAll: vi.fn(), search: vi.fn(), searchMine: vi.fn(),
    create: vi.fn(), update: vi.fn(), getById: vi.fn(),
    verify: vi.fn(), stopSending: vi.fn(), cancelRegistration: vi.fn(),
    assignSlot: vi.fn(), unassignSlot: vi.fn(),
  },
  parkingSlotService: { listFree: vi.fn() },
}));

vi.mock('../services/household.service', () => ({
  householdService: { listAll: vi.fn() },
}));

function adminToken() {
  const payload = btoa(JSON.stringify({ roles: ['ADMIN'] })).replace(/=+$/g, '');
  localStorage.setItem(TOKEN_KEY, `header.${payload}.signature`);
}

const pending = {
  id: 2, householdId: 9, licensePlate: '30B-22222', type: 'CAR',
  registeredDate: '2026-01-02', isActive: false, status: 'PENDING_VERIFICATION', version: 3,
};
const sending = {
  id: 3, householdId: 9, licensePlate: '31C-33333', type: 'MOTORBIKE',
  registeredDate: '2026-01-03', isActive: true, status: 'SENDING', parkingSlotId: 5,
  parkingSlotCode: 'A01', version: 4,
};

describe('VehiclePage admin actions (FE-4, UC046-048)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminToken();
    vi.mocked(vehicleService.search).mockResolvedValue([pending, sending] as never);
    vi.mocked(vehicleService.searchMine).mockResolvedValue([]);
    vi.mocked(vehicleService.update).mockResolvedValue({} as never);
    vi.mocked(vehicleService.verify).mockResolvedValue({} as never);
    vi.mocked(vehicleService.stopSending).mockResolvedValue({} as never);
    vi.mocked(vehicleService.cancelRegistration).mockResolvedValue({} as never);
    vi.mocked(vehicleService.assignSlot).mockResolvedValue({} as never);
    vi.mocked(vehicleService.unassignSlot).mockResolvedValue({} as never);
    vi.mocked(parkingSlotService.listFree).mockResolvedValue([
      { id: 6, code: 'A02' },
    ] as never);
    vi.mocked(householdService.listAll).mockResolvedValue([
      { id: 9, householdCode: 'HH09' },
    ] as never);
  });

  it('searches through the UC046 search endpoint with filters instead of loading a page', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <VehiclePage />
      </AuthProvider>,
    );

    await screen.findByText('30B-22222');
    expect(vehicleService.search).toHaveBeenCalled();
    expect(vehicleService.list).not.toHaveBeenCalled();

    await pickByLabel(user, 'Filter status', 'Pending verification');
    await user.type(screen.getByLabelText('Apartment number'), '101');
    await user.click(screen.getByRole('button', { name: 'Search vehicles' }));

    await waitFor(() => expect(vehicleService.search).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'PENDING_VERIFICATION', apartmentNumber: '101' }),
    ));
  });

  it('verifies a pending vehicle as approved with a reason', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <VehiclePage />
      </AuthProvider>,
    );

    await user.click((await screen.findAllByRole('button', { name: 'Verify' }))[0]);
    await user.type(screen.getByLabelText('Verification reason'), 'Plate matches papers');
    await user.click(screen.getByRole('button', { name: 'Confirm verification' }));

    await waitFor(() => expect(vehicleService.verify).toHaveBeenCalledWith(2, {
      approved: true, reason: 'Plate matches papers',
    }));
  });

  it('rejects verification with a reason', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <VehiclePage />
      </AuthProvider>,
    );

    await user.click((await screen.findAllByRole('button', { name: 'Verify' }))[0]);
    await pickByLabel(user, 'Verification decision', 'Not verified — cancel registration');
    await user.type(screen.getByLabelText('Verification reason'), 'Plate mismatch');
    await user.click(screen.getByRole('button', { name: 'Confirm verification' }));

    await waitFor(() => expect(vehicleService.verify).toHaveBeenCalledWith(2, {
      approved: false, reason: 'Plate mismatch',
    }));
  });

  it('stops a sending vehicle with a reason', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <VehiclePage />
      </AuthProvider>,
    );

    // UX-4: Stop sending nằm trong Dropdown thao tác phụ của dòng SENDING.
    await user.click(await screen.findByRole('button', { name: /More actions/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Stop sending' }));
    await user.type(screen.getByLabelText('Stop reason'), 'Resident moved away');
    await user.click(screen.getByRole('button', { name: 'Confirm stop sending' }));

    await waitFor(() => expect(vehicleService.stopSending).toHaveBeenCalledWith(3, {
      reason: 'Resident moved away',
    }));
  });

  it('cancels a sending registration requiring a reason, and releases its slot', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <VehiclePage />
      </AuthProvider>,
    );

    await user.click(await screen.findByRole('button', { name: /More actions/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Release parking slot' }));
    await user.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: 'Release parking slot' }));
    await waitFor(() => expect(vehicleService.unassignSlot).toHaveBeenCalledWith(3));

    await user.click(await screen.findByRole('button', { name: /More actions/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel registration' }));
    await user.type(screen.getByLabelText('Cancellation reason'), 'Registered by mistake');
    await user.click(screen.getByRole('button', { name: 'Confirm cancellation' }));

    await waitFor(() => expect(vehicleService.cancelRegistration).toHaveBeenCalledWith(3, {
      reason: 'Registered by mistake',
    }));
  });

  it('assigns a free parking slot to a sending vehicle without one', async () => {
    vi.mocked(vehicleService.search).mockResolvedValue([
      { ...sending, parkingSlotId: undefined, parkingSlotCode: undefined },
    ] as never);
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <VehiclePage />
      </AuthProvider>,
    );

    await user.click(await screen.findByRole('button', { name: /More actions/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Assign parking slot' }));
    await pickByLabel(user, 'Parking slot', 'A02');
    await user.click(screen.getByRole('button', { name: 'Confirm assign slot' }));

    await waitFor(() => expect(vehicleService.assignSlot).toHaveBeenCalledWith(3, 6));
  });

  it('opens the vehicle detail with overview, parking slot and danger zone tabs (UX-4)', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <VehiclePage />
      </AuthProvider>,
    );

    await user.click((await screen.findAllByRole('button', { name: 'View' }))[1]);
    expect(await screen.findByText('Vehicle 31C-33333')).toBeTruthy();
    expect(screen.getByText('Awaiting verification')).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: /Parking slot/ }));
    expect(await screen.findByText('Current slot: A01')).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: /Stop \/ cancel registration/ }));
    await user.click(await screen.findByRole('button', { name: 'Cancel registration' }));
    await user.type(screen.getByLabelText('Cancellation reason'), 'Wrong vehicle');
    await user.click(screen.getByRole('button', { name: 'Confirm cancellation' }));

    await waitFor(() => expect(vehicleService.cancelRegistration).toHaveBeenCalledWith(3, {
      reason: 'Wrong vehicle',
    }));
  });

  it('sends the vehicle version when editing', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <VehiclePage />
      </AuthProvider>,
    );

    await user.click((await screen.findAllByRole('button', { name: 'Edit' }))[0]);
    // UX-4: sửa xe mở trong Drawer. Nhãn 'License plate' còn ở ô lọc phía sau Drawer nên truy vấn trong dialog.
    const plateInput = await within(screen.getByRole('dialog')).findByLabelText('License plate');
    await user.clear(plateInput);
    await user.type(plateInput, '30B-22223');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(vehicleService.update).toHaveBeenCalledWith(
      2,
      expect.objectContaining({ licensePlate: '30B-22223', version: 3 }),
    ));
  });
});
