import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { pickByLabel } from './selectHelper';
import VehicleFeePage from '../pages/VehicleFeePage';
import { vehicleFeeService, vehicleService } from '../services/vehicle.service';

vi.mock('../services/vehicle.service', () => ({
  vehicleFeeService: {
    list: vi.fn(), listAll: vi.fn(), create: vi.fn(), update: vi.fn(), createDayTicket: vi.fn(),
    renew: vi.fn(), markPaid: vi.fn(), remove: vi.fn(),
    listByVehicle: vi.fn(), listByVehicleAndMonth: vi.fn(),
  },
  vehicleService: { listAll: vi.fn() },
}));

const fee = {
  id: 31, vehicleId: 7, monthYear: '2026-12', ticketType: 'MONTHLY',
  amount: 100000, isPaid: false,
};

describe('VehicleFeePage (FE-4)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(vehicleFeeService.listAll).mockResolvedValue([fee] as never);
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
    await user.clear(screen.getByLabelText('Month (yyyy-MM)'));
    // UX-3: ô tháng là DatePicker hiển thị MM/YYYY — gõ theo định dạng hiển thị rồi Enter để chốt giá trị.
    await user.type(screen.getByLabelText('Month (yyyy-MM)'), '01/2027{enter}');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(vehicleFeeService.update).toHaveBeenCalledWith(
      31,
      expect.objectContaining({ vehicleId: 7, monthYear: '2027-01', ticketType: 'MONTHLY' }),
    ));
  });

  it('queries fees by vehicle, and by vehicle and month when a month is given', async () => {
    const user = userEvent.setup();
    render(<VehicleFeePage />);

    await screen.findByText('2026-12');
    await pickByLabel(user, 'Query vehicle', '30B-22222');
    await user.click(screen.getByRole('button', { name: 'Search by vehicle' }));
    await waitFor(() => expect(vehicleFeeService.listByVehicle).toHaveBeenCalledWith(8, 0, 20));

    await user.type(screen.getByLabelText('Query month (yyyy-MM)'), '12/2026{enter}');
    await user.click(screen.getByRole('button', { name: 'Search by vehicle' }));
    await waitFor(() => expect(vehicleFeeService.listByVehicleAndMonth).toHaveBeenCalledWith(8, '2026-12', 0, 20));
  });
});
