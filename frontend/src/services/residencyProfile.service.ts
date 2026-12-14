import api, { unwrap } from './api';
import type { ResidencyProfile } from '../types/domain';

export interface ResidencyProfileParams {
  scope: string;
  apartmentId?: number;
  householdId?: number;
  residentId?: number;
  fromDate: string;
  toDate: string;
  agencyName?: string;
  documentNumber?: string;
  includeContact?: boolean;
  includeHouseholdContact?: boolean;
  includeOwnerContact?: boolean;
  includeRecordedBy?: boolean;
  includeChangeReason?: boolean;
  page?: number;
  size?: number;
  format?: 'CSV' | 'PRINT';
}

export const residencyProfileService = {
  preview: (params: ResidencyProfileParams) =>
    unwrap<ResidencyProfile>(api.get('/residency-profiles', { params })),
  /** UC015: kết xuất CSV/PRINT đi đường blob riêng, không qua unwrap envelope. */
  async exportProfile(data: ResidencyProfileParams): Promise<Blob> {
    const response = await api.post('/residency-profiles/export', data, { responseType: 'blob' });
    return response.data as Blob;
  },
};
