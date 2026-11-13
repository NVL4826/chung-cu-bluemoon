import api, { unwrap } from './api';
import type { Donation, DonationCampaign, Page } from '../types/domain';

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

export const donationCampaignService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<DonationCampaign>>(api.get('/donation-campaigns', { params: { page, size } })),
  listActive: () => unwrap<DonationCampaign[]>(api.get('/donation-campaigns/active')),
  listAll: async (): Promise<DonationCampaign[]> => {
    const page = await unwrap<Page<DonationCampaign>>(
      api.get('/donation-campaigns', { params: { page: 0, size: 200 } }));
    return page.content;
  },
  create: (data: DonationCampaignRequest) =>
    unwrap<DonationCampaign>(api.post('/donation-campaigns', data)),
  update: (id: number, data: DonationCampaignRequest) =>
    unwrap<DonationCampaign>(api.put(`/donation-campaigns/${id}`, data)),
  remove: (id: number) => unwrap<void>(api.delete(`/donation-campaigns/${id}`)),
};
