import api, { unwrap } from './api';
import type { ChangeType, Page, PopulationChange } from '../types/domain';

export interface PopulationChangeRequest {
  residentId: number;
  householdId?: number;
  changeType: ChangeType;
  startDate: string;
  endDate?: string;
  reason?: string;
  destinationAddress?: string;
  sourceAddress?: string;
}

export const populationChangeService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<PopulationChange>>(api.get('/population-changes', { params: { page, size } })),
  create: (data: PopulationChangeRequest) =>
    unwrap<PopulationChange>(api.post('/population-changes', data)),
};
