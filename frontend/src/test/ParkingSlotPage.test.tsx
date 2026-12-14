import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ParkingSlotPage from '../pages/ParkingSlotPage';
import { parkingSlotService } from '../services/vehicle.service';

vi.mock('../services/vehicle.service', () => ({
  parkingSlotService: {
    list: vi.fn(), listFree: vi.fn(), getById: vi.fn(),
    create: vi.fn(), update: vi.fn(), stopUsing: vi.fn(), vehicleBySlot: vi.fn(),
  },
  vehicleService: {},
}));

const slot = {
  id: 5, code: 'A01', area: 'Zone A', description: 'Near gate', stopped: false,
  occupied: true, currentVehicleId: 21, occupancyStatus: 'OCCUPIED', currentVehiclePlate: '29A-11111',
};

describe('ParkingSlotPage (FE-4, UC049/050)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(parkingSlotService.list).mockResolvedValue([slot] as never);
    vi.mocked(parkingSlotService.create).mockResolvedValue({} as never);
    vi.mocked(parkingSlotService.update).mockResolvedValue({} as never);
    vi.mocked(parkingSlotService.stopUsing).mockResolvedValue({} as never);
    vi.mocked(parkingSlotService.vehicleBySlot).mockResolvedValue({
      slot,
      vehicle: {
        id: 21, householdId: 7, licensePlate: '29A-11111', type: 'CAR',
        status: 'SENDING', isActive: true, apartmentNumber: '101', householdHeadName: 'Nguyen Van A',
      },
    } as never);
  });

  it('creates a parking slot', async () => {
    const user = userEvent.setup();
    render(<ParkingSlotPage />);

    // UX-2: form tạo nằm trong Drawer, mở bằng nút ở PageHeader.
    await user.click(await screen.findByRole('button', { name: /New parking slot/ }));
    await user.type(await screen.findByLabelText('Code'), 'B02');
    await user.type(screen.getByLabelText('Area'), 'Zone B');
    await user.click(screen.getByRole('button', { name: 'Create slot' }));

    await waitFor(() => expect(parkingSlotService.create).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'B02', area: 'Zone B' }),
    ));
  });

  it('edits an existing slot', async () => {
    const user = userEvent.setup();
    render(<ParkingSlotPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.clear(screen.getByLabelText('Description'));
    await user.type(screen.getByLabelText('Description'), 'Moved near gate');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(parkingSlotService.update).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ code: 'A01', description: 'Moved near gate' }),
    ));
  });

  it('stops using a free slot after confirmation', async () => {
    vi.mocked(parkingSlotService.list).mockResolvedValue([
      { ...slot, occupied: false, currentVehicleId: null, currentVehiclePlate: null, occupancyStatus: 'EMPTY' },
    ] as never);
    const user = userEvent.setup();
    render(<ParkingSlotPage />);

    await user.click(await screen.findByRole('button', { name: 'Stop using' }));
    const dialog = await screen.findByRole('dialog');
    const { within } = await import('@testing-library/react');
    await user.click(within(dialog).getByRole('button', { name: 'Stop using' }));

    await waitFor(() => expect(parkingSlotService.stopUsing).toHaveBeenCalledWith(5));
  });

  it('filters by code and free-only through list params', async () => {
    const user = userEvent.setup();
    render(<ParkingSlotPage />);

    await screen.findByText('A01');
    await user.type(screen.getByPlaceholderText(/Slot code/), 'A0');
    await user.click(screen.getByLabelText('Free slots only'));
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => expect(parkingSlotService.list).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'A0', free: true }),
    ));
  });

  it('shows the vehicle currently parked at the slot', async () => {
    const user = userEvent.setup();
    render(<ParkingSlotPage />);

    await user.click(await screen.findByRole('button', { name: 'View vehicle' }));
    expect(await screen.findAllByText('29A-11111')).toBeTruthy();
    expect(screen.getByText(/Nguyen Van A/)).toBeTruthy();
    expect(parkingSlotService.vehicleBySlot).toHaveBeenCalledWith(5);
  });
});
