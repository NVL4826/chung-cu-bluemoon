import api, { unwrap } from './api';
import type { Complaint, ComplaintStatus, ComplaintType } from '../types/domain';

export interface CreateComplaintRequest {
  type: ComplaintType;
  title: string;
  content: string;
}

export interface ComplaintAdminListParams {
  status?: ComplaintStatus | string;
  type?: ComplaintType | string;
  title?: string;
  from?: string;
  to?: string;
  apartmentNumber?: string;
  headName?: string;
}

export interface ComplaintMineListParams {
  title?: string;
  from?: string;
  to?: string;
  type?: ComplaintType | string;
  status?: ComplaintStatus | string;
}

/**
 * UC054-056 (NV06): cư dân gửi/xem khiếu nại của hộ mình; Ban quản trị tra cứu,
 * tiếp nhận và xử lý kèm phản hồi.
 */
export const complaintService = {
  submit: (data: CreateComplaintRequest) => unwrap<Complaint>(api.post('/complaints', data)),
  listMine: (params?: ComplaintMineListParams) =>
    unwrap<Complaint[]>(api.get('/complaints/my', { params })),
  getMine: (id: number) => unwrap<Complaint>(api.get(`/complaints/my/${id}`)),
  listForAdmin: (params?: ComplaintAdminListParams) =>
    unwrap<Complaint[]>(api.get('/complaints', { params })),
  getForAdmin: (id: number) => unwrap<Complaint>(api.get(`/complaints/${id}`)),
  receive: (id: number) => unwrap<Complaint>(api.post(`/complaints/${id}/receive`)),
  process: (id: number, data: { response: string }) =>
    unwrap<Complaint>(api.post(`/complaints/${id}/process`, data)),
};
