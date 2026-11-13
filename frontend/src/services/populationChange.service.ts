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
  pending: () => unwrap<PopulationChange[]>(api.get('/population-changes/pending')),
  create: (data: PopulationChangeRequest) =>
    unwrap<PopulationChange>(api.post('/population-changes', data)),
  update: (id: number, data: PopulationChangeRequest) =>
    unwrap<PopulationChange>(api.put(`/population-changes/${id}`, data)),
  remove: (id: number) => unwrap<void>(api.delete(`/population-changes/${id}`)),
  approve: (id: number) => unwrap<PopulationChange>(api.post(`/population-changes/${id}/approve`)),
  reject: (id: number) => unwrap<PopulationChange>(api.post(`/population-changes/${id}/reject`)),
};
