import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ApartmentPage from '../pages/ApartmentPage';
import { apartmentService } from '../services/apartment.service';

vi.mock('../services/apartment.service', () => ({
  apartmentService: {
    list: vi.fn(), listAll: vi.fn(), getById: vi.fn(), getDetail: vi.fn(),
    create: vi.fn(), update: vi.fn(),
    addOwnership: vi.fn(), updateOwnership: vi.fn(), endOwnership: vi.fn(), replaceOwnership: vi.fn(),
  },
}));

const apartment = {
  id: 10, code: 'CH0101', apartmentNumber: '101', floor: 1, type: '2BR', areaM2: 80,
  occupied: true, version: 3,
  activeOwners: [{
    id: 21, apartmentId: 10, ownerType: 'INDIVIDUAL', name: 'Old Owner',
    startDate: '2026-01-01', version: 5,
  }],
  ownershipHistory: [],
};

const detail = {
  ...apartment,
  activeOwners: [...apartment.activeOwners, { id: 22, apartmentId: 10, ownerType: 'INDIVIDUAL', name: 'Second Owner', startDate: '2026-02-01', version: 2 }],
  currentHouseholdId: 7, currentHeadName: 'Nguyen Van A',
  currentHouseholdPhoneNumber: '0901234567',
  ownershipHistory: {
    content: [
      { ...apartment.activeOwners[0], endDate: '2025-01-01', endReason: 'Sold' },
      { id: 20, apartmentId: 10, ownerType: 'INDIVIDUAL', name: 'First Owner', startDate: '2024-01-01', endDate: '2025-01-01', endReason: 'Sold', version: 1 },
    ],
    totalElements: 2, totalPages: 1, number: 0, size: 20,
  },
};

describe('ApartmentPage (FE-3, UC010-013)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apartmentService.listAll).mockResolvedValue([] as never);
    vi.mocked(apartmentService.list).mockResolvedValue({
      content: [apartment], totalElements: 1, totalPages: 1, number: 0, size: 20,
    } as never);
    vi.mocked(apartmentService.getDetail).mockResolvedValue(detail as never);
    vi.mocked(apartmentService.create).mockResolvedValue({} as never);
    vi.mocked(apartmentService.update).mockResolvedValue({} as never);
    vi.mocked(apartmentService.addOwnership).mockResolvedValue({} as never);
    vi.mocked(apartmentService.updateOwnership).mockResolvedValue({} as never);
    vi.mocked(apartmentService.endOwnership).mockResolvedValue({} as never);
    vi.mocked(apartmentService.replaceOwnership).mockResolvedValue({} as never);
  });

  it('creates an apartment with initial owners', async () => {
    const user = userEvent.setup();
    render(<ApartmentPage />);

    await screen.findByText('CH0101');
    // UX-3: form tạo nằm trong Drawer; ô ngày là DatePicker hiển thị MM/DD/YYYY.
    await user.click(screen.getByRole('button', { name: /New apartment/ }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(await dialog.findByLabelText('Apartment number'), '202');
    await user.type(dialog.getByLabelText('Floor'), '2');
    await user.type(dialog.getByLabelText('Area (m²)'), '75');
    await user.type(dialog.getByLabelText('Type'), '2BR');
    await user.type(dialog.getByLabelText('Owner name'), 'Tran Van B');
    const effInput = await dialog.findByLabelText('Owners effective date');
    await user.clear(effInput);
    await user.type(effInput, '02/01/2026{enter}');
    await user.click(screen.getByRole('button', { name: 'Create apartment' }));

    await waitFor(() => expect(apartmentService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        apartmentNumber: '202',
        floor: 2,
        areaM2: 75,
        owners: [expect.objectContaining({ ownerType: 'INDIVIDUAL', name: 'Tran Van B', startDate: '2026-02-01' })],
      }),
    ));
  });

  it('supports multiple initial owner rows (co-ownership)', async () => {
    const user = userEvent.setup();
    render(<ApartmentPage />);

    await screen.findByText('CH0101');
    await user.click(screen.getByRole('button', { name: /New apartment/ }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(await dialog.findByLabelText('Apartment number'), '203');
    await user.type(dialog.getByLabelText('Area (m²)'), '60');
    await user.type(dialog.getByLabelText('Floor'), '2');
    await user.type(dialog.getByLabelText('Type'), '2BR');
    await user.type(dialog.getByLabelText('Owner name'), 'Owner One');
    const effInput2 = await dialog.findByLabelText('Owners effective date');
    await user.clear(effInput2);
    await user.type(effInput2, '02/01/2026{enter}');
    await user.click(dialog.getByRole('button', { name: 'Add owner' }));
    await user.type(dialog.getAllByLabelText('Owner name')[1], 'Owner Two');
    await user.click(screen.getByRole('button', { name: 'Create apartment' }));

    await waitFor(() => expect(apartmentService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        owners: [
          expect.objectContaining({ name: 'Owner One' }),
          expect.objectContaining({ name: 'Owner Two' }),
        ],
      }),
    ));
  });

  it('editing an apartment sends its version and no owners', async () => {
    const user = userEvent.setup();
    render(<ApartmentPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.clear(screen.getByLabelText('Area (m²)'));
    await user.type(screen.getByLabelText('Area (m²)'), '90');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(apartmentService.update).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ apartmentNumber: '101', areaM2: 90, version: 3 }),
    ));
    const payload = vi.mocked(apartmentService.update).mock.calls[0][1] as unknown as Record<string, unknown>;
    expect(payload.owners).toBeUndefined();
  });

  it('shows ownership history and ends an active ownership with reason and version', async () => {
    const user = userEvent.setup();
    render(<ApartmentPage />);

    await user.click(await screen.findByRole('button', { name: 'View' }));
    expect(await screen.findByText('First Owner')).toBeTruthy();
    expect(screen.getByText(/Nguyen Van A/)).toBeTruthy();

    await user.click((await screen.findAllByRole('button', { name: 'End ownership' }))[0]);
    const endDateInput = screen.getByLabelText('Ownership end date');
    await user.clear(endDateInput);
    await user.type(endDateInput, '06/01/2026{enter}');
    await user.type(screen.getByLabelText('Reason'), 'Sold to another buyer');
    await user.click(screen.getByRole('button', { name: 'Confirm end ownership' }));
    await user.click(screen.getByRole('button', { name: 'Confirm end ownership' }));

    await waitFor(() => expect(apartmentService.endOwnership).toHaveBeenCalledWith(10, 21, {
      endDate: '2026-06-01', reason: 'Sold to another buyer', version: 5,
    }));
  });

  it('replaces an ownership with a new owner', async () => {
    const user = userEvent.setup();
    render(<ApartmentPage />);

    await user.click(await screen.findByRole('button', { name: 'View' }));
    await screen.findByText('First Owner');
    await user.click((await screen.findAllByRole('button', { name: 'Replace ownership' }))[0]);
    const newName = screen.getByLabelText('New owner name');
    await user.clear(newName);
    await user.type(newName, 'New Owner');
    const allStartDates = screen.getAllByLabelText('Start date');
    const startDate = allStartDates[allStartDates.length - 1];
    // DatePicker đã có giá trị: đặt trực tiếp chuỗi hiển thị rồi blur để chốt (clear+gõ không thay được trong jsdom).
    fireEvent.change(startDate, { target: { value: '06/02/2026' } });
    fireEvent.blur(startDate);
    await user.type(screen.getByLabelText('Reason'), 'Owner changed');
    await user.click(screen.getByRole('button', { name: 'Confirm replace ownership' }));
    await user.click(screen.getByRole('button', { name: 'Confirm replace ownership' }));

    await waitFor(() => expect(apartmentService.replaceOwnership).toHaveBeenCalledWith(
      10, 21,
      expect.objectContaining({ name: 'New Owner', startDate: '2026-06-02', reason: 'Owner changed', version: 5 }),
    ));
  });
});
