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
}

export const donationService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<Donation>>(api.get('/donations', { params: { page, size } })),
  listByHousehold: (householdId: number) =>
    unwrap<Donation[]>(api.get(`/donations/household/${householdId}`)),
  create: (data: DonationRequest) => unwrap<Donation>(api.post('/donations', data)),
  update: (id: number, data: DonationRequest) => unwrap<Donation>(api.put(`/donations/${id}`, data)),
  remove: (id: number) => unwrap<void>(api.delete(`/donations/${id}`)),
};

export const donationTypeService = {
  listActive: () =>
    unwrap<DonationType[]>(api.get('/donation-types', { params: { active: true } })),
};

export const donationCampaignService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<DonationCampaign>>(api.get('/donation-campaigns', { params: { page, size } })),
  listActive: () => unwrap<DonationCampaign[]>(api.get('/donation-campaigns/active')),
  listAll: (): Promise<DonationCampaign[]> =>
    fetchAllPages<DonationCampaign>((page, size) => donationCampaignService.list(page, size)),
  create: (data: DonationCampaignRequest) =>
    unwrap<DonationCampaign>(api.post('/donation-campaigns', data)),
  update: (id: number, data: DonationCampaignRequest) =>
    unwrap<DonationCampaign>(api.put(`/donation-campaigns/${id}`, data)),
  remove: (id: number) => unwrap<void>(api.delete(`/donation-campaigns/${id}`)),
};
