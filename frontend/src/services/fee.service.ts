import api, { unwrap } from './api';
import type { FeeCollection, FeeType, Page } from '../types/domain';

export type FeeTypeRequest = Omit<FeeType, 'id' | 'createdBy' | 'createdAt'>;
export interface FeeCollectionRequest {
  householdId: number;
  feeTypeId: number;
  yearMonth: string;
  amount: number;
  isPaid?: boolean;
  paidDate?: string;
  paidBy?: string;
  collectedBy?: string;
}

export const feeTypeService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<FeeType>>(api.get('/fee-types', { params: { page, size } })),
  required: () => unwrap<FeeType[]>(api.get('/fee-types/required')),
  create: (data: FeeTypeRequest) => unwrap<FeeType>(api.post('/fee-types', data)),
  update: (id: number, data: FeeTypeRequest) => unwrap<FeeType>(api.put(`/fee-types/${id}`, data)),
  remove: (id: number) => unwrap<void>(api.delete(`/fee-types/${id}`)),
};

export const feeCollectionService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<FeeCollection>>(api.get('/fee-collections', { params: { page, size } })),
  listByHousehold: (householdId: number) =>
    unwrap<FeeCollection[]>(api.get(`/fee-collections/household/${householdId}`)),
  listByMonth: (yearMonth: string) =>
    unwrap<FeeCollection[]>(api.get(`/fee-collections/year-month/${yearMonth}`)),
  create: (data: FeeCollectionRequest) => unwrap<FeeCollection>(api.post('/fee-collections', data)),
  update: (id: number, data: FeeCollectionRequest) =>
    unwrap<FeeCollection>(api.put(`/fee-collections/${id}`, data)),
  markPaid: (id: number, collectedBy: string) =>
    unwrap<FeeCollection>(api.post(`/fee-collections/${id}/mark-as-paid`, null, { params: { collectedBy } })),
  remove: (id: number) => unwrap<void>(api.delete(`/fee-collections/${id}`)),
  generateMonthly: (yearMonth: string) =>
    unwrap<void>(api.post(`/fee-collections/generate-monthly/${yearMonth}`)),
  statistics: (yearMonth: string) =>
    unwrap<Record<string, number>>(api.get(`/fee-collections/statistics/${yearMonth}`)),
};
