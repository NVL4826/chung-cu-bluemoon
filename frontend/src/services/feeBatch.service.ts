import api, { unwrap } from './api';
import type { FeeBatch, FeeBatchPreview, FeeBatchStatus } from '../types/domain';

export interface OnBehalfAmountRequest {
  householdId: number;
  amountVnd: number;
}

export interface FeeBatchTypeRequest {
  feeTypeId: number;
  unitPriceVnd?: number;
  motorbikePriceVnd?: number;
  carPriceVnd?: number;
  onBehalfAmounts?: OnBehalfAmountRequest[];
}

export interface CreateFeeBatchRequest {
  name?: string;
  description?: string;
  period: string;
  dueDate?: string;
  types: FeeBatchTypeRequest[];
  version?: number;
  replacesBatchId?: number;
}

export const feeBatchService = {
  list: (params?: { status?: FeeBatchStatus | string; period?: string; dueFrom?: string; dueTo?: string }) =>
    unwrap<FeeBatch[]>(api.get('/fee-batches', { params })),
  getById: (id: number) => unwrap<FeeBatch>(api.get(`/fee-batches/${id}`)),
  createDraft: (data: CreateFeeBatchRequest) =>
    unwrap<FeeBatch>(api.post('/fee-batches', data)),
  updateDraft: (id: number, data: CreateFeeBatchRequest) =>
    unwrap<FeeBatch>(api.put(`/fee-batches/${id}`, data)),
  preview: (id: number) => unwrap<FeeBatchPreview>(api.get(`/fee-batches/${id}/preview`)),
  issue: (id: number) => unwrap<FeeBatch>(api.post(`/fee-batches/${id}/issue`)),
  close: (id: number) => unwrap<FeeBatch>(api.post(`/fee-batches/${id}/close`)),
  cancelDraft: (id: number) => unwrap<FeeBatch>(api.post(`/fee-batches/${id}/cancel-draft`)),
  replace: (id: number) => unwrap<FeeBatch>(api.post(`/fee-batches/${id}/replace`)),
};
