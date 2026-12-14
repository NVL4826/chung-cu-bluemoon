import api, { unwrap } from './api';
import type {
  Nv07DonationCampaignOption,
  Nv07DonationStatsView,
  Nv07HouseholdCountView,
  Nv07HouseholdQueryView,
  Nv07OverdueView,
  Nv07ParkingHouseholdsView,
  Nv07ParkingStatsView,
  Nv07TypeSummaryView,
} from '../types/domain';

export interface Nv07HouseholdQueryParams {
  householdId?: number;
  feeTypeId?: number;
  status?: string;
  apartmentNumber?: string;
  headName?: string;
}

export interface Nv07OverdueParams {
  cutoffDate?: string;
  overdueOnly?: boolean;
  householdId?: number;
  feeTypeId?: number;
  expectedVersion?: number;
}

export interface Nv07DonationCampaignListParams {
  donationTypeId?: number;
  from?: string;
  to?: string;
}

/**
 * Thống kê NV07 chỉ Ban quản trị (UC057-062): truy vấn theo hộ/loại trong đợt thu,
 * đếm hộ tại ngày chốt, quá hạn, đóng góp theo đợt và gửi xe.
 */
export const nv07StatisticsService = {
  householdQuery: (batchId: number, params?: Nv07HouseholdQueryParams) =>
    unwrap<Nv07HouseholdQueryView>(api.get(`/statistics/fee-batches/${batchId}/households`, { params })),
  typeSummary: (batchId: number) =>
    unwrap<Nv07TypeSummaryView>(api.get(`/statistics/fee-batches/${batchId}/types`)),
  householdCounts: (batchId: number, cutoffDate?: string) =>
    unwrap<Nv07HouseholdCountView>(api.get(`/statistics/fee-batches/${batchId}/household-counts`, {
      params: { ...(cutoffDate ? { cutoffDate } : {}) },
    })),
  overdueHouseholds: (batchId: number, params?: Nv07OverdueParams) =>
    unwrap<Nv07OverdueView>(api.get(`/statistics/fee-batches/${batchId}/overdue-households`, { params })),
  donationCampaignOptions: (params?: Nv07DonationCampaignListParams) =>
    unwrap<Nv07DonationCampaignOption[]>(api.get('/statistics/donation-campaigns', { params })),
  donationStats: (campaignId: number, includeLines = false) =>
    unwrap<Nv07DonationStatsView>(api.get(`/statistics/donation-campaigns/${campaignId}`, {
      params: { includeLines },
    })),
  parkingStats: () => unwrap<Nv07ParkingStatsView>(api.get('/statistics/parking')),
  parkingHouseholds: (vehicleType?: string) =>
    unwrap<Nv07ParkingHouseholdsView>(api.get('/statistics/parking/households', {
      params: { ...(vehicleType ? { vehicleType } : {}) },
    })),
};
