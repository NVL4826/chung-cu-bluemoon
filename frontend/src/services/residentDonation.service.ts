import api, { unwrap } from './api';
import type { Donation, DonationRegistrationView } from '../types/domain';

/**
 * UC043 kênh cư dân: hộ tự đăng ký/sửa/huỷ đóng góp tự nguyện trong phạm vi hộ mình
 * (/resident/donations). Lưu ý backend yêu cầu role RESIDENT trong khi tài khoản cư dân
 * hiện mang role USER — xem báo cáo FE-6.
 */
export const residentDonationService = {
  status: (campaignId: number) =>
    unwrap<DonationRegistrationView>(api.get(`/resident/donations/campaigns/${campaignId}`)),
  register: (campaignId: number, amountVnd: number) =>
    unwrap<Donation>(api.post(`/resident/donations/campaigns/${campaignId}/register`, { amountVnd })),
  updateAmount: (id: number, amountVnd: number, version?: number) =>
    unwrap<Donation>(api.put(`/resident/donations/${id}/amount`, { amountVnd, version })),
  cancel: (id: number) => unwrap<Donation>(api.post(`/resident/donations/${id}/cancel`)),
};
