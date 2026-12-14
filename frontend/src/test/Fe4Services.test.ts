import { describe, expect, it } from 'vitest';
import { donationCampaignService, donationService, donationTypeService } from '../services/donation.service';
import { parkingSlotService, vehicleFeeService, vehicleService } from '../services/vehicle.service';

describe('FE-4 services', () => {
  it('donation type service exposes CRUD, detail and stop-applying', () => {
    for (const method of ['list', 'listActive', 'getById', 'getDetail', 'create', 'update', 'stopApplying']) {
      expect(typeof (donationTypeService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });

  it('donation campaign service exposes lifecycle actions', () => {
    for (const method of ['open', 'close', 'cancelDraft']) {
      expect(typeof (donationCampaignService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });

  it('donation service exposes register/pay/cancel-registration and registered-unpaid', () => {
    for (const method of ['listByCampaign', 'listRegisteredUnpaid', 'register', 'pay', 'cancelRegistration']) {
      expect(typeof (donationService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });

  it('parking slot service exposes management plus vehicle-by-slot', () => {
    for (const method of ['list', 'listFree', 'getById', 'create', 'update', 'stopUsing', 'vehicleBySlot']) {
      expect(typeof (parkingSlotService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });

  it('vehicle service exposes search and lifecycle actions; dead DELETE is gone', () => {
    for (const method of ['search', 'getById', 'verify', 'stopSending', 'cancelRegistration', 'assignSlot', 'unassignSlot']) {
      expect(typeof (vehicleService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
    expect((vehicleService as unknown as Record<string, unknown>).remove).toBeUndefined();
  });

  it('vehicle fee service exposes update and queries by vehicle/month', () => {
    for (const method of ['update', 'listByVehicle', 'listByVehicleAndMonth']) {
      expect(typeof (vehicleFeeService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });
});
