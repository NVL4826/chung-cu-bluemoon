import { describe, expect, it } from 'vitest';
import { apartmentService } from '../services/apartment.service';
import { householdService, residentService } from '../services/household.service';
import { populationChangeService } from '../services/populationChange.service';
import { residencyProfileService } from '../services/residencyProfile.service';

describe('FE-3 NV01 services', () => {
  it('apartment service exposes CRUD, detail and ownership lifecycle', () => {
    for (const method of ['list', 'listAll', 'getById', 'getDetail', 'create', 'update', 'addOwnership', 'updateOwnership', 'endOwnership', 'replaceOwnership']) {
      expect(typeof (apartmentService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });

  it('household service exposes contact-only update, change head, end and detail (legacy full update gone)', () => {
    for (const method of ['list', 'create', 'updateContact', 'changeHead', 'end', 'getDetail']) {
      expect(typeof (householdService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
    expect((householdService as unknown as Record<string, unknown>).update).toBeUndefined();
  });

  it('resident service exposes filtered list and detail', () => {
    for (const method of ['list', 'listAll', 'getDetail', 'create', 'update']) {
      expect(typeof (residentService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });

  it('population change service exposes extend, filtered lists and detail', () => {
    for (const method of ['list', 'create', 'getById', 'listByResident', 'listByHousehold', 'extendTemporaryResidence']) {
      expect(typeof (populationChangeService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });

  it('residency profile service exposes preview and blob export', () => {
    for (const method of ['preview', 'exportProfile']) {
      expect(typeof (residencyProfileService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });
});
