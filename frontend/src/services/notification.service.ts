import api, { unwrap } from './api';
import type { NotificationAudience, NotificationRecord } from '../types/domain';

export interface SendNotificationRequest {
  title: string;
  content: string;
  audience: NotificationAudience;
  householdId?: number;
  feeBatchId?: number;
}

export interface NotificationAdminListParams {
  audience?: NotificationAudience | string;
  active?: boolean;
  title?: string;
  from?: string;
  to?: string;
  householdId?: number;
}

export interface NotificationMineListParams {
  title?: string;
  from?: string;
  to?: string;
}

/**
 * UC051-053 (NV06): Ban quản trị gửi/thu hồi/tra cứu thông báo (xem trước rồi gửi ở UI);
 * cư dân xem hộp thông báo của mình.
 */
export const notificationService = {
  send: (data: SendNotificationRequest) => unwrap<NotificationRecord>(api.post('/notifications', data)),
  listForAdmin: (params?: NotificationAdminListParams) =>
    unwrap<NotificationRecord[]>(api.get('/notifications', { params })),
  getForAdmin: (id: number) => unwrap<NotificationRecord>(api.get(`/notifications/${id}`)),
  retract: (id: number) => unwrap<NotificationRecord>(api.post(`/notifications/${id}/retract`)),
  listMine: (params?: NotificationMineListParams) =>
    unwrap<NotificationRecord[]>(api.get('/notifications/my', { params })),
  getMine: (id: number) => unwrap<NotificationRecord>(api.get(`/notifications/my/${id}`)),
};
