import api, { unwrap } from './api';
import type { Invoice, InvoiceCandidate, InvoiceStatus } from '../types/domain';

export interface CreateInvoiceRequest {
  feeBatchId: number;
  householdId: number;
  batchVersion?: number;
}

export interface CancelInvoiceRequest {
  reason: string;
  version?: number;
}

export const invoiceService = {
  list: (params?: { feeBatchId?: number; householdId?: number; status?: InvoiceStatus | string }) =>
    unwrap<Invoice[]>(api.get('/invoices', { params })),
  getById: (id: number) => unwrap<Invoice>(api.get(`/invoices/${id}`)),
  create: (data: CreateInvoiceRequest) => unwrap<Invoice>(api.post('/invoices', data)),
  cancel: (id: number, data: CancelInvoiceRequest) =>
    unwrap<Invoice>(api.post(`/invoices/${id}/cancel`, data)),
  candidates: (feeBatchId: number, params?: { apartmentNumber?: string; headName?: string }) =>
    unwrap<InvoiceCandidate[]>(api.get(`/invoices/fee-batch/${feeBatchId}/candidates`, { params })),
  listByHousehold: (householdId: number) =>
    unwrap<Invoice[]>(api.get(`/invoices/household/${householdId}`)),
};
