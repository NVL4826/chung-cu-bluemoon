import api, { fetchAllPages, unwrap } from './api';
import type { Household, HouseholdRequest, Page, Resident, ResidentRequest } from '../types/domain';

export const householdService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<Household>>(api.get('/households', { params: { page, size } })),
  listAll: () => fetchAllPages<Household>((page, size) => householdService.list(page, size)),
  getById: (id: number) => unwrap<Household>(api.get(`/households/${id}`)),
  getByCode: (code: string) => unwrap<Household>(api.get(`/households/code/${code}`)),
  search: (keyword: string) => unwrap<Household[]>(api.get('/households/search', { params: { keyword } })),
  create: (data: HouseholdRequest) => unwrap<Household>(api.post('/households', data)),
  update: (id: number, data: HouseholdRequest) => unwrap<Household>(api.put(`/households/${id}`, data)),
  remove: (id: number) => unwrap<void>(api.delete(`/households/${id}`)),
};

export const residentService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<Resident>>(api.get('/residents', { params: { page, size } })),
  listAll: () => fetchAllPages<Resident>((page, size) => residentService.list(page, size)),
  getById: (id: number) => unwrap<Resident>(api.get(`/residents/${id}`)),
  listByHousehold: (householdId: number) =>
    unwrap<Resident[]>(api.get(`/residents/household/${householdId}`)),
  search: (keyword: string) => unwrap<Resident[]>(api.get('/residents/search', { params: { keyword } })),
  create: (data: ResidentRequest) => unwrap<Resident>(api.post('/residents', data)),
  update: (id: number, data: ResidentRequest) => unwrap<Resident>(api.put(`/residents/${id}`, data)),
  remove: (id: number) => unwrap<void>(api.delete(`/residents/${id}`)),
};
