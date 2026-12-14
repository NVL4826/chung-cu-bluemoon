import { describe, expect, it } from 'vitest';
import { populationChangeService } from '../services/populationChange.service';
import { vehicleService } from '../services/vehicle.service';

describe('FE-1 removed dead service calls', () => {
  it('population changes no longer expose pending/approve/reject/update/remove', () => {
    const service = populationChangeService as unknown as Record<string, unknown>;
    expect(service.pending).toBeUndefined();
    expect(service.approve).toBeUndefined();
    expect(service.reject).toBeUndefined();
    expect(service.update).toBeUndefined();
    expect(service.remove).toBeUndefined();
    expect(typeof service.list).toBe('function');
    expect(typeof service.create).toBe('function');
  });

  it('vehicles no longer expose toggleStatus', () => {
    const service = vehicleService as unknown as Record<string, unknown>;
    expect(service.toggleStatus).toBeUndefined();
  });
});
