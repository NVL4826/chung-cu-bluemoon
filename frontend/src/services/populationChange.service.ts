import api, { fetchAllPages, unwrap } from './api';
import type { ChangeType, Gender, Page, PopulationChange } from '../types/domain';

export interface PopulationChangeRequest {
  residentId?: number;
  newResidentFullName?: string;
  newResidentDateOfBirth?: string;
  newResidentGender?: Gender;
  newResidentPhoneNumber?: string;
  newResidentEmail?: string;
  householdId?: number;
  changeType: ChangeType;
  startDate: string;
  endDate?: string;
  reason?: string;
  destinationAddress?: string;
  sourceAddress?: string;
  version?: number;
  newHeadResidentId?: number;
  endHousehold?: boolean;
}

export interface ExtendTemporaryResidenceRequest {
  residentId: number;
  householdId?: number;
  newEndDate: string;
  version?: number;
}

export const populationChangeService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<PopulationChange>>(api.get('/population-changes', { params: { page, size } })),
  // FE-6: gom trang 20 mục thay tải list(0, 100).
  listAll: () => fetchAllPages<PopulationChange>((page, size) => populationChangeService.list(page, size)),
  getById: (id: number) => unwrap<PopulationChange>(api.get(`/population-changes/${id}`)),
  listByResident: (residentId: number) =>
    unwrap<PopulationChange[]>(api.get(`/population-changes/resident/${residentId}`)),
  listByHousehold: (householdId: number) =>
    unwrap<PopulationChange[]>(api.get(`/population-changes/household/${householdId}`)),
  create: (data: PopulationChangeRequest) =>
    unwrap<PopulationChange>(api.post('/population-changes', data)),
  extendTemporaryResidence: (data: ExtendTemporaryResidenceRequest) =>
    unwrap<PopulationChange>(api.post('/population-changes/extend-temporary-residence', data)),
};
