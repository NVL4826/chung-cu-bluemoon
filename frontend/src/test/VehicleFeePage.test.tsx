import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { pickByLabel } from './selectHelper';
import VehicleFeePage from '../pages/VehicleFeePage';
import { vehicleFeeConfigService, vehicleFeeService, vehicleService } from '../services/vehicle.service';

vi.mock('../services/vehicle.service', () => ({
  vehicleFeeService: {
    list: vi.fn(), listAll: vi.fn(), create: vi.fn(), update: vi.fn(), createDayTicket: vi.fn(),
    renew: vi.fn(), markPaid: vi.fn(), remove: vi.fn(),
    listByVehicle: vi.fn(), listByVehicleAndMonth: vi.fn(),
  },
  vehicleService: { listAll: vi.fn() },
  vehicleFeeConfigService: { listAll: vi.fn() },
}));

const fee = {
  id: 31, vehicleId: 7, monthYear: '2026-12', ticketType: 'MONTHLY',
  amount: 100000, isPaid: false,
};

describe('VehicleFeePage (FE-4)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(vehicleFeeService.listAll).mockResolvedValue([fee] as never);
    vi.mocked(vehicleFeeConfigService.listAll).mockResolvedValue([] as never);
    vi.mocked(vehicleService.listAll).mockResolvedValue([
      { id: 7, licensePlate: '29A-11111' },
      { id: 8, licensePlate: '30B-22222' },
    ] as never);
    vi.mocked(vehicleFeeService.update).mockResolvedValue({} as never);
    vi.mocked(vehicleFeeService.listByVehicle).mockResolvedValue({
      content: [fee], totalElements: 1, totalPages: 1, number: 0, size: 20,
    } as never);
    vi.mocked(vehicleFeeService.listByVehicleAndMonth).mockResolvedValue({
      content: [fee], totalElements: 1, totalPages: 1, number: 0, size: 20,
    } as never);
  });

  it('edits a vehicle fee through PUT update', async () => {
    const user = userEvent.setup();
    render(<VehicleFeePage />);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.clear(screen.getByLabelText('Month'));
    // UX-3: ô tháng là DatePicker hiển thị MM/YYYY — gõ theo định dạng hiển thị rồi Enter để chốt giá trị.
    await user.type(screen.getByLabelText('Month'), '01/2027{enter}');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(vehicleFeeService.update).toHaveBeenCalledWith(
      31,
      expect.objectContaining({ vehicleId: 7, monthYear: '2027-01', ticketType: 'MONTHLY' }),
    ));
  });

  it('filters fees by vehicle and month on Search without the old show-all split', async () => {
    const user = userEvent.setup();
    render(<VehicleFeePage />);

    expect(await screen.findByText(/12\/2026/)).toBeTruthy();
    await pickByLabel(user, 'License plate', '29A-11111');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText(/12\/2026/)).toBeTruthy();

    const monthInput = await screen.findByLabelText('Month to look up');
    await user.clear(monthInput);
    await user.type(monthInput, '01/2027{enter}');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(screen.queryByText(/12\/2026/)).toBeNull());
    expect(vehicleFeeService.listByVehicle).not.toHaveBeenCalled();
  });
});
