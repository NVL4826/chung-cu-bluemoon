import api, { fetchAllPages, unwrap } from './api';
import type { Donation, DonationCampaign, DonationType, Page } from '../types/domain';

export interface DonationRequest {
  householdId: number;
  donationCampaignId: number;
  amount: number;
  donationDate?: string;
}

export interface DonationCampaignRequest {
  name: string;
  description: string;
  startDate: string;
  endDate?: string;
  targetAmount?: number;
  donationTypeId: number;
  version?: number;
}

export interface DonationTypeRequest {
  name: string;
  description?: string;
  version?: number;
}

export interface RegisterDonationRequest {
  householdId: number;
  amountVnd: number;
}

export interface DonationTypeDetail {
  donationType: DonationType;
  campaigns: Array<{
    id: number;
    name: string;
    startDate?: string;
    endDate?: string;
    status?: string;
  }>;
}

export const donationService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<Donation>>(api.get('/donations', { params: { page, size } })),
  // FE-6: gom trang 20 mục thay tải list(0, 100).
  listAll: () => fetchAllPages<Donation>((page, size) => donationService.list(page, size)),
  listByHousehold: (householdId: number) =>
    unwrap<Donation[]>(api.get(`/donations/household/${householdId}`)),
  listByCampaign: (campaignId: number) =>
    unwrap<Donation[]>(api.get(`/donations/campaign/${campaignId}`)),
  /** UC044: hộ đã đăng ký chưa nộp trong đợt, lọc tùy chọn số căn/chủ hộ. */
  listRegisteredUnpaid: (campaignId: number, params?: { apartmentNumber?: string; headName?: string }) =>
    unwrap<Donation[]>(api.get(`/donations/campaign/${campaignId}/registered-unpaid`, { params })),
  create: (data: DonationRequest) => unwrap<Donation>(api.post('/donations', data)),
  update: (id: number, data: DonationRequest) => unwrap<Donation>(api.put(`/donations/${id}`, data)),
  register: (campaignId: number, data: RegisterDonationRequest) =>
    unwrap<Donation>(api.post(`/donations/campaign/${campaignId}/register`, data)),
  /** UC044: ghi nhận hộ đã nộp tiền mặt cho khoản đã đăng ký. */
  pay: (id: number) => unwrap<Donation>(api.post(`/donations/${id}/pay`)),
  cancelRegistration: (id: number) =>
    unwrap<Donation>(api.post(`/donations/${id}/cancel-registration`)),
  remove: (id: number) => unwrap<void>(api.delete(`/donations/${id}`)),
};

export const donationTypeService = {
  list: (params?: { keyword?: string; active?: boolean }) =>
    unwrap<DonationType[]>(api.get('/donation-types', { params })),
  listActive: () =>
    unwrap<DonationType[]>(api.get('/donation-types', { params: { active: true } })),
  getById: (id: number) => unwrap<DonationType>(api.get(`/donation-types/${id}`)),
  getDetail: (id: number) =>
    unwrap<DonationTypeDetail>(api.get(`/donation-types/${id}/detail`)),
  create: (data: DonationTypeRequest) => unwrap<DonationType>(api.post('/donation-types', data)),
  update: (id: number, data: DonationTypeRequest) =>
    unwrap<DonationType>(api.put(`/donation-types/${id}`, data)),
  stopApplying: (id: number) =>
    unwrap<DonationType>(api.post(`/donation-types/${id}/stop-applying`)),
};

export const donationCampaignService = {
  list: (page = 0, size = 20, params?: { name?: string; donationTypeId?: number; status?: string; startFrom?: string; startTo?: string }) =>
    unwrap<Page<DonationCampaign>>(api.get('/donation-campaigns', { params: { page, size, ...params } })),
  listActive: () => unwrap<DonationCampaign[]>(api.get('/donation-campaigns/active')),
  listAll: (params?: { name?: string; donationTypeId?: number; status?: string; startFrom?: string; startTo?: string }): Promise<DonationCampaign[]> =>
    fetchAllPages<DonationCampaign>((page, size) => donationCampaignService.list(page, size, params)),
  create: (data: DonationCampaignRequest) =>
    unwrap<DonationCampaign>(api.post('/donation-campaigns', data)),
  update: (id: number, data: DonationCampaignRequest) =>
    unwrap<DonationCampaign>(api.put(`/donation-campaigns/${id}`, data)),
  open: (id: number) => unwrap<DonationCampaign>(api.post(`/donation-campaigns/${id}/open`)),
  close: (id: number) => unwrap<DonationCampaign>(api.post(`/donation-campaigns/${id}/close`)),
  cancelDraft: (id: number) =>
    unwrap<DonationCampaign>(api.post(`/donation-campaigns/${id}/cancel-draft`)),
  remove: (id: number) => unwrap<void>(api.delete(`/donation-campaigns/${id}`)),
};
