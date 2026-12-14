import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { pickByLabel } from './selectHelper';
import HouseholdPage from '../pages/HouseholdPage';
import { householdService, residentService } from '../services/household.service';
import { apartmentService } from '../services/apartment.service';

vi.mock('../services/household.service', () => ({
  householdService: {
    list: vi.fn(), listAll: vi.fn(), getById: vi.fn(), getDetail: vi.fn(), search: vi.fn(),
    create: vi.fn(), updateContact: vi.fn(), changeHead: vi.fn(), end: vi.fn(), remove: vi.fn(),
  },
  residentService: { listAll: vi.fn(), listByHousehold: vi.fn() },
}));

vi.mock('../services/apartment.service', () => ({
  apartmentService: { list: vi.fn(), listAll: vi.fn() },
}));

const household = {
  id: 3, householdCode: 'HH03', apartmentNumber: '101', areaM2: 80, address: '',
  ownerName: 'Nguyen Van A', phoneNumber: '0901111111', contactEmail: 'a@example.com',
  status: 'ACTIVE', version: 7, residentCount: 2,
  members: [], donations: [], feeCollections: [], populationChanges: [],
};

describe('HouseholdPage (FE-3, UC007/008)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(householdService.list).mockResolvedValue({
      content: [household], totalElements: 1, totalPages: 1, number: 0, size: 20,
    } as never);
    vi.mocked(householdService.create).mockResolvedValue({} as never);
    vi.mocked(householdService.updateContact).mockResolvedValue({} as never);
    vi.mocked(householdService.changeHead).mockResolvedValue({} as never);
    vi.mocked(householdService.end).mockResolvedValue({} as never);
    vi.mocked(householdService.getDetail).mockResolvedValue({
      ...household,
      headName: 'Nguyen Van A', headIsCurrent: true,
      contactPhoneNumber: '0901111111', contactEmail: 'a@example.com',
      members: {
        content: [{
          resident: {
            id: 9, householdId: 3, fullName: 'Nguyen Van A', dateOfBirth: '1990-01-01',
            gender: 'MALE', relationshipWithOwner: 'OWNER', isOwner: true,
          },
          latestChangeInHousehold: {
            id: 1, changeType: 'MOVE_IN', startDate: '2026-01-01', isApproved: true,
          },
          leaveChange: null,
        }],
        totalElements: 1, totalPages: 1, number: 0, size: 20,
      },
    } as never);
    vi.mocked(apartmentService.listAll).mockResolvedValue([
      { id: 10, apartmentNumber: '101', areaM2: 80, occupied: false },
    ] as never);
    vi.mocked(residentService.listAll).mockResolvedValue([
      { id: 44, fullName: 'Former Head', apartmentNumber: '099' },
    ] as never);
    vi.mocked(residentService.listByHousehold).mockResolvedValue([
      { id: 9, fullName: 'Nguyen Van A' },
      { id: 12, fullName: 'Tran Thi C' },
    ] as never);
  });

  async function fillCommon(user: ReturnType<typeof userEvent.setup>) {
    await screen.findByText('HH03');
    // UX-3: form tạo hộ nằm trong Drawer; ô ngày là DatePicker hiển thị MM/DD/YYYY.
    await user.click(screen.getByRole('button', { name: /New household/ }));
    await pickByLabel(user, 'Apartment', '101 (80 m²)');
    await user.type(await screen.findByLabelText('Move-in date'), '01/05/2026{enter}');
    await user.type(screen.getByLabelText('Move-in reason'), 'Moved in for work');
  }

  it('creates a household in an empty apartment with a new head profile', async () => {
    const user = userEvent.setup();
    render(<HouseholdPage />);
    await fillCommon(user);

    await user.type(screen.getByLabelText('Head full name'), 'Le Van D');
    await user.type(screen.getByLabelText('Head date of birth'), '03/04/1992{enter}');
    await user.click(screen.getByRole('button', { name: 'Create household' }));

    await waitFor(() => expect(householdService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        apartmentId: 10,
        headFullName: 'Le Van D',
        headDateOfBirth: '1992-03-04',
        moveInDate: '2026-01-05',
        moveInReason: 'Moved in for work',
      }),
    ));
    const payload = vi.mocked(householdService.create).mock.calls[0][0] as Record<string, unknown>;
    expect(payload.headResidentId).toBeUndefined();
    expect(payload.apartmentNumber).toBeUndefined();
  });

  it('creates a household headed by an existing former resident', async () => {
    const user = userEvent.setup();
    render(<HouseholdPage />);
    await fillCommon(user);

    await pickByLabel(user, 'Head source', 'Former resident profile');
    await pickByLabel(user, 'Former resident', 'Former Head (099)');
    await user.click(screen.getByRole('button', { name: 'Create household' }));

    await waitFor(() => expect(householdService.create).toHaveBeenCalledWith(
      expect.objectContaining({ apartmentId: 10, headResidentId: 44 }),
    ));
  });

  it('edits only the household contact details, with version', async () => {
    const user = userEvent.setup();
    render(<HouseholdPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const phone = await screen.findByLabelText('Contact phone number');
    await user.clear(phone);
    await user.type(phone, '0902222222');
    await user.click(screen.getByRole('button', { name: 'Save contact' }));

    await waitFor(() => expect(householdService.updateContact).toHaveBeenCalledWith(3, {
      phoneNumber: '0902222222', email: 'a@example.com', version: 7,
    }));
  });

  it('changes the head of household', async () => {
    const user = userEvent.setup();
    render(<HouseholdPage />);

    await user.click(await screen.findByRole('button', { name: 'Change head' }));
    await pickByLabel(user, 'New head resident', 'Tran Thi C');
    await user.click(screen.getByRole('button', { name: 'Confirm change head' }));

    await waitFor(() => expect(householdService.changeHead).toHaveBeenCalledWith(3, {
      residentId: 12, version: 7,
    }));
  });

  it('ends the household with a reason and version', async () => {
    const user = userEvent.setup();
    render(<HouseholdPage />);

    await user.click(await screen.findByRole('button', { name: 'End household' }));
    await user.type(screen.getByLabelText('End date'), '06/01/2026');
    await user.type(screen.getByLabelText('End reason'), 'Whole household moved away');
    await user.click(screen.getByRole('button', { name: 'Confirm end household' }));

    await waitFor(() => expect(householdService.end).toHaveBeenCalledWith(3, {
      endDate: '2026-06-01', reason: 'Whole household moved away', version: 7,
    }));
  });

  it('shows household detail with members and their latest change', async () => {
    const user = userEvent.setup();
    render(<HouseholdPage />);

    await user.click(await screen.findByRole('button', { name: 'Details' }));
    expect((await screen.findAllByText('Nguyen Van A')).length).toBeGreaterThan(0);
    expect(screen.getByText(/MOVE_IN/)).toBeTruthy();
    expect(householdService.getDetail).toHaveBeenCalledWith(3, 0, 20);
  });
});
