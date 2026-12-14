import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { pickByLabel } from './selectHelper';
import ResidencyProfilePage from '../pages/ResidencyProfilePage';
import { residencyProfileService } from '../services/residencyProfile.service';
import { apartmentService } from '../services/apartment.service';
import { householdService, residentService } from '../services/household.service';

vi.mock('../services/residencyProfile.service', () => ({
  residencyProfileService: { preview: vi.fn(), exportProfile: vi.fn() },
}));

vi.mock('../services/apartment.service', () => ({
  apartmentService: { listAll: vi.fn() },
}));

vi.mock('../services/household.service', () => ({
  householdService: { listAll: vi.fn() },
  residentService: { listAll: vi.fn() },
}));

const profile = {
  scope: 'APARTMENT', scopeLabel: 'Can ho 101', fromDate: '2026-01-01', toDate: '2026-12-14',
  createdAt: '2026-12-14T10:00:00', createdBy: 'admin', agencyName: 'CA Phuong 1',
  documentNumber: '12/2026', apartmentCount: 1, householdCount: 1, memberRowCount: 1,
  distinctResidentCount: 1,
  apartments: [{
    apartmentId: 10, code: 'CH0101', apartmentNumber: '101', areaM2: 80, floor: 1,
    type: '2BR', statusAtEnd: 'OCCUPIED',
    owners: [{
      ownerType: 'INDIVIDUAL', name: 'Nguyen Van A', phoneNumber: '0901111111',
      startDate: '2024-01-01', effectiveAtEnd: true,
    }],
    households: [{
      householdId: 3, apartmentNumber: '101', statusAtEnd: 'ACTIVE',
      startDate: '2026-01-01T00:00:00', headName: 'Nguyen Van A',
      phoneNumber: '0901111111', email: 'a@example.com',
      members: [{
        residentId: 9, fullName: 'Nguyen Van A', birthYear: 1990, gender: 'MALE',
        phoneNumber: '0901111111', joinedAt: '2026-01-01', head: true,
        statusAtEnd: 'PERMANENT',
        changes: [{
          changeType: 'MOVE_IN', startDate: '2026-01-01', reason: 'Moved in',
        }],
      }],
    }],
  }],
};

describe('ResidencyProfilePage (FE-3, UC015)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apartmentService.listAll).mockResolvedValue([
      { id: 10, apartmentNumber: '101' },
    ] as never);
    vi.mocked(householdService.listAll).mockResolvedValue([
      { id: 3, householdCode: 'HH03', apartmentNumber: '101' },
    ] as never);
    vi.mocked(residentService.listAll).mockResolvedValue([
      { id: 9, fullName: 'Nguyen Van A' },
    ] as never);
    vi.mocked(residencyProfileService.preview).mockResolvedValue(profile as never);
    vi.mocked(residencyProfileService.exportProfile).mockResolvedValue(
      new Blob(['col1,col2'], { type: 'text/csv' }),
    );
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:mock'),
      revokeObjectURL: vi.fn(),
    });
  });

  async function fillScope(user: ReturnType<typeof userEvent.setup>) {
    render(<ResidencyProfilePage />);
    await pickByLabel(user, 'Scope', 'One apartment');
    await pickByLabel(user, 'Apartment', '101');
    // UX-6: From/To date là DatePicker hiển thị MM/DD/YYYY.
    const fromInput = await screen.findByLabelText('From date');
    await user.clear(fromInput);
    await user.type(fromInput, '01/01/2026{enter}');
    const toInput = await screen.findByLabelText('To date');
    await user.clear(toInput);
    await user.type(toInput, '12/14/2026{enter}');
    await user.type(screen.getByLabelText('Agency name'), 'CA Phuong 1');
    await user.type(screen.getByLabelText('Document number'), '12/2026');
  }

  it('previews nested apartment/household/member blocks for a scope', async () => {
    const user = userEvent.setup();
    await fillScope(user);
    await user.click(screen.getByLabelText('Change reason'));

    await user.click(screen.getByRole('button', { name: 'Preview profile' }));

    await waitFor(() => expect(residencyProfileService.preview).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: 'APARTMENT', apartmentId: 10, fromDate: '2026-01-01', toDate: '2026-12-14',
        agencyName: 'CA Phuong 1', documentNumber: '12/2026', includeContact: true, includeHouseholdContact: true, includeOwnerContact: true, includeRecordedBy: true,
      }),
    ));
    expect(await screen.findByText(/Can ho 101/)).toBeTruthy();
    expect(screen.getAllByText('Nguyen Van A').length).toBeGreaterThan(0);
    expect(screen.getByText(/Moved in/)).toBeTruthy();
  });

  it('exports the profile as CSV through the blob path with the CSV format', async () => {
    const user = userEvent.setup();
    await fillScope(user);
    await user.click(screen.getByRole('button', { name: 'Preview profile' }));
    await screen.findByText(/Can ho 101/);

    await user.click(screen.getByRole('button', { name: 'Export spreadsheet' }));

    await waitFor(() => expect(residencyProfileService.exportProfile).toHaveBeenCalledWith(
      expect.objectContaining({ scope: 'APARTMENT', apartmentId: 10, format: 'CSV' }),
    ));
    expect(URL.createObjectURL).toHaveBeenCalled();
  });

  it('exports the profile as PRINT through the blob path with the PRINT format', async () => {
    const user = userEvent.setup();
    await fillScope(user);
    await user.click(screen.getByRole('button', { name: 'Preview profile' }));
    await screen.findByText(/Can ho 101/);

    await user.click(screen.getByRole('button', { name: 'Export printable version' }));

    await waitFor(() => expect(residencyProfileService.exportProfile).toHaveBeenCalledWith(
      expect.objectContaining({ scope: 'APARTMENT', format: 'PRINT' }),
    ));
  });
});
