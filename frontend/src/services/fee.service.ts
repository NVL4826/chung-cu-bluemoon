import api, { fetchAllPages, unwrap } from './api';
import type { FeeCalculationType, FeeCollection, FeeType, Page } from '../types/domain';

/** UC027: danh mục chỉ gồm tên, mô tả tùy chọn và cách tính dự kiến; đơn giá nhập ở đợt thu. */
export interface FeeTypeRequest {
  name: string;
  description?: string | null;
  calculationType: FeeCalculationType;
}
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
  listAll: () => fetchAllPages<FeeType>((page, size) => feeTypeService.list(page, size)),
  active: () => unwrap<FeeType[]>(api.get('/fee-types/active')),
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
  statistics: (yearMonth: string) =>
    unwrap<Record<string, number>>(api.get(`/fee-collections/statistics/${yearMonth}`)),
};
