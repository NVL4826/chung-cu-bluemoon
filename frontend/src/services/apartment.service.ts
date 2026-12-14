import api, { fetchAllPages, unwrap } from './api';
import type { Apartment, ApartmentDetail, Ownership, OwnerType, Page } from '../types/domain';

export interface OwnershipRequest {
  ownerType: OwnerType;
  name: string;
  phoneNumber?: string;
  email?: string;
  startDate: string;
  reason?: string;
  version?: number;
}

export interface ApartmentRequest {
  apartmentNumber: string;
  floor?: number;
  type?: string;
  areaM2: number;
  owners?: OwnershipRequest[];
  ownerStartDate?: string;
  version?: number;
}

export interface EndOwnershipRequest {
  endDate?: string;
  reason?: string;
  version?: number;
}

export interface ReplaceOwnershipRequest {
  ownerType: OwnerType;
  name: string;
  phoneNumber?: string;
  email?: string;
  startDate: string;
  reason?: string;
  version?: number;
}

export interface ApartmentListParams {
  apartmentNumber?: string;
  code?: string;
  floor?: number;
  type?: string;
  areaFrom?: number;
  areaTo?: number;
  ownerName?: string;
  occupied?: boolean;
  sort?: string;
}

export const apartmentService = {
  list: (page = 0, size = 20, params?: ApartmentListParams) =>
    unwrap<Page<Apartment>>(api.get('/apartments', { params: { page, size, ...params } })),
  listAll: (params?: ApartmentListParams) =>
    fetchAllPages<Apartment>((page, size) => apartmentService.list(page, size, params)),
  getById: (id: number) => unwrap<Apartment>(api.get(`/apartments/${id}`)),
  getDetail: (id: number, page = 0, size = 20) =>
    unwrap<ApartmentDetail>(api.get(`/apartments/${id}/detail`, { params: { page, size } })),
  create: (data: ApartmentRequest) => unwrap<Apartment>(api.post('/apartments', data)),
  update: (id: number, data: ApartmentRequest) => unwrap<Apartment>(api.put(`/apartments/${id}`, data)),
  addOwnership: (id: number, data: OwnershipRequest) =>
    unwrap<Ownership>(api.post(`/apartments/${id}/owners`, data)),
  updateOwnership: (id: number, ownershipId: number, data: OwnershipRequest) =>
    unwrap<Ownership>(api.put(`/apartments/${id}/owners/${ownershipId}`, data)),
  endOwnership: (id: number, ownershipId: number, data: EndOwnershipRequest) =>
    unwrap<Ownership>(api.post(`/apartments/${id}/owners/${ownershipId}/end`, data)),
  replaceOwnership: (id: number, ownershipId: number, data: ReplaceOwnershipRequest) =>
    unwrap<Ownership>(api.post(`/apartments/${id}/owners/${ownershipId}/replace`, data)),
};
