import api, { fetchAllPages, unwrap } from './api';
import type {
  Household,
  HouseholdDetail,
  HouseholdRequest,
  Page,
  Resident,
  ResidentDetail,
  ResidentRequest,
  ResidencyStatus,
} from '../types/domain';

export interface UpdateHouseholdContactRequest {
  phoneNumber?: string;
  email?: string;
  version?: number;
}

export interface ChangeHeadRequest {
  residentId: number;
  version?: number;
}

export interface EndHouseholdRequest {
  endDate?: string;
  reason: string;
  version?: number;
}

export interface HouseholdListParams {
  apartmentNumber?: string;
  headName?: string;
  status?: string;
  sort?: string;
}

export const householdService = {
  list: (page = 0, size = 20, params?: HouseholdListParams) =>
    unwrap<Page<Household>>(api.get('/households', { params: { page, size, ...params } })),
  listAll: () => fetchAllPages<Household>((page, size) => householdService.list(page, size)),
  getById: (id: number) => unwrap<Household>(api.get(`/households/${id}`)),
  getByCode: (code: string) => unwrap<Household>(api.get(`/households/code/${code}`)),
  getDetail: (id: number, page = 0, size = 20) =>
    unwrap<HouseholdDetail>(api.get(`/households/${id}/detail`, { params: { page, size } })),
  search: (keyword: string) => unwrap<Household[]>(api.get('/households/search', { params: { keyword } })),
  create: (data: HouseholdRequest) => unwrap<Household>(api.post('/households', data)),
  /** UC008: sửa hộ chỉ nhận liên lạc riêng của hộ. */
  updateContact: (id: number, data: UpdateHouseholdContactRequest) =>
    unwrap<Household>(api.put(`/households/${id}`, data)),
  changeHead: (id: number, data: ChangeHeadRequest) =>
    unwrap<Household>(api.post(`/households/${id}/head`, data)),
  end: (id: number, data: EndHouseholdRequest) =>
    unwrap<Household>(api.post(`/households/${id}/end`, data)),
  remove: (id: number) => unwrap<void>(api.delete(`/households/${id}`)),
};

export interface ResidentListParams {
  apartmentNumber?: string;
  name?: string;
  phone?: string;
  scope?: 'RESIDING' | 'ENDED' | 'ALL';
  residencyStatus?: ResidencyStatus | string;
  sort?: string;
}

export const residentService = {
  list: (page = 0, size = 20, params?: ResidentListParams) =>
    unwrap<Page<Resident>>(api.get('/residents', { params: { page, size, ...params } })),
  listAll: (params?: ResidentListParams) =>
    fetchAllPages<Resident>((page, size) => residentService.list(page, size, params)),
  getById: (id: number) => unwrap<Resident>(api.get(`/residents/${id}`)),
  getDetail: (id: number, page = 0, size = 20) =>
    unwrap<ResidentDetail>(api.get(`/residents/${id}/detail`, { params: { page, size } })),
  listByHousehold: (householdId: number) =>
    unwrap<Resident[]>(api.get(`/residents/household/${householdId}`)),
  search: (keyword: string) => unwrap<Resident[]>(api.get('/residents/search', { params: { keyword } })),
  create: (data: ResidentRequest) => unwrap<Resident>(api.post('/residents', data)),
  update: (id: number, data: ResidentRequest) => unwrap<Resident>(api.put(`/residents/${id}`, data)),
  remove: (id: number) => unwrap<void>(api.delete(`/residents/${id}`)),
};
