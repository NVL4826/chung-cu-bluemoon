import api, { unwrap } from './api';
import type { HistoryRecord, Page } from '../types/domain';

export const historyService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<HistoryRecord>>(api.get('/history', { params: { page, size } })),
  listByEntityType: (entityType: string) =>
    unwrap<HistoryRecord[]>(api.get(`/history/entity-type/${entityType}`)),
  listByActionType: (actionType: string) =>
    unwrap<HistoryRecord[]>(api.get(`/history/action-type/${actionType}`)),
  // FE-6: đào xuống toàn bộ lịch sử của một bản ghi (entityId dạng chuỗi như backend trả).
  listByEntity: (entityType: string, entityId: string) =>
    unwrap<HistoryRecord[]>(api.get(`/history/entity/${entityType}/${entityId}`)),
};
