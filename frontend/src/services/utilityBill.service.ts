import api, { fetchAllPages, unwrap } from './api';
import type { Page, UtilityBill, UtilityType } from '../types/domain';

export interface UtilityBillRequest {
  householdId: number;
  monthYear: string;
  type: UtilityType;
  amount: number;
}

export const utilityBillService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<UtilityBill>>(api.get('/utility-bills', { params: { page, size } })),
  // FE-6: gom trang 20 mục thay tải list(0, 100).
  listAll: () => fetchAllPages<UtilityBill>((page, size) => utilityBillService.list(page, size)),
  listByHousehold: (householdId: number, page = 0, size = 20) =>
    unwrap<Page<UtilityBill>>(api.get(`/utility-bills/household/${householdId}`, { params: { page, size } })),
  create: (data: UtilityBillRequest) => unwrap<UtilityBill>(api.post('/utility-bills', data)),
  update: (id: number, data: UtilityBillRequest) =>
    unwrap<UtilityBill>(api.put(`/utility-bills/${id}`, data)),
  remove: (id: number) => unwrap<void>(api.delete(`/utility-bills/${id}`)),
  markPaid: (id: number) => unwrap<UtilityBill>(api.patch(`/utility-bills/${id}/mark-as-paid`)),
  unmarkPaid: (id: number, reason: string) => unwrap<UtilityBill>(api.patch(`/utility-bills/${id}/unmark-as-paid`, { reason })),
};
