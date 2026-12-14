import api, { fetchAllPages, unwrap } from './api';
import type { FeeBatchHouseholdBrief, FeeBatchHouseholdCollectionsView, FeeCalculationType, FeeCollection, FeeType, FeeTypeDetail, Page } from '../types/domain';

/** UC027: danh mục chỉ gồm tên, mô tả tùy chọn và cách tính dự kiến; đơn giá nhập ở đợt thu. */
export interface FeeTypeRequest {
  name: string;
  description?: string | null;
  calculationType: FeeCalculationType;
  version?: number;
}

export const feeTypeService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<FeeType>>(api.get('/fee-types', { params: { page, size } })),
  listAll: () => fetchAllPages<FeeType>((page, size) => feeTypeService.list(page, size)),
  active: () => unwrap<FeeType[]>(api.get('/fee-types/active')),
  getDetail: (id: number) => unwrap<FeeTypeDetail>(api.get(`/fee-types/${id}/detail`)),
  create: (data: FeeTypeRequest) => unwrap<FeeType>(api.post('/fee-types', data)),
  update: (id: number, data: FeeTypeRequest) => unwrap<FeeType>(api.put(`/fee-types/${id}`, data)),
  stopApplying: (id: number) => unwrap<FeeType>(api.post(`/fee-types/${id}/stop-applying`)),
  remove: (id: number) => unwrap<void>(api.delete(`/fee-types/${id}`)),
};

/** FE-2: Khoản thu chỉ sinh từ Đợt thu đã phát hành; nộp tiền đi đường Payment/Hoá đơn (UC039-042). */
export const feeCollectionService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<FeeCollection>>(api.get('/fee-collections', { params: { page, size } })),
  listByHousehold: (householdId: number) =>
    unwrap<FeeCollection[]>(api.get(`/fee-collections/household/${householdId}`)),
  listByMonth: (yearMonth: string) =>
    unwrap<FeeCollection[]>(api.get(`/fee-collections/year-month/${yearMonth}`)),
  statistics: (yearMonth: string) =>
    unwrap<Record<string, number>>(api.get(`/fee-collections/statistics/${yearMonth}`)),
  listHouseholdsInBatch: (feeBatchId: number, params?: { apartmentNumber?: string; headName?: string }) =>
    unwrap<FeeBatchHouseholdBrief[]>(api.get(`/fee-collections/batch/${feeBatchId}/households`, { params })),
  listByBatchHousehold: (feeBatchId: number, householdId: number, feeTypeId?: number) =>
    unwrap<FeeBatchHouseholdCollectionsView>(api.get(`/fee-collections/batch/${feeBatchId}/household/${householdId}`, { params: feeTypeId ? { feeTypeId } : undefined })),
};
