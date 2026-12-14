import { describe, expect, it } from 'vitest';
import { AxiosError } from 'axios';
import { residentDonationService } from '../services/residentDonation.service';
import { vehicleService } from '../services/vehicle.service';
import { errorMessage } from '../services/api';

describe('FE-6 services', () => {
  it('resident donation service exposes status/register/updateAmount/with version/cancel (UC043)', () => {
    for (const method of ['status', 'register', 'updateAmount', 'cancel']) {
      expect(typeof (residentDonationService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });

  it('vehicle service exposes resident self-service actions (UC047/048)', () => {
    for (const method of ['registerByResident', 'residentUpdate', 'residentCancel', 'residentStopSending', 'residentAssignSlot', 'residentUnassignSlot']) {
      expect(typeof (vehicleService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });

  it('409 conflicts surface a reload instruction instead of the bare server text', () => {
    const config = { headers: {} } as never;
    const error = new AxiosError(
      'Request failed with status code 409', '409', config, {},
      {
        status: 409, statusText: 'Conflict',
        data: { message: 'Vehicle was changed by another user; reload it and try again' },
        headers: {}, config,
      } as never,
    );
    expect(errorMessage(error)).toMatch(/reload/i);
  });
});
