import api, { unwrap } from './api';
import type { PaymentRecord, QrTransaction } from '../types/domain';

export interface CashPaymentRequest {
  invoiceId: number;
  feeCollectionIds: number[];
}

export interface CancelPaymentRequest {
  reason: string;
  refundTxCode?: string;
  refundConfirmed?: boolean;
}

export interface QrConfirmRequest {
  gatewaySuccess: boolean;
  paidAt?: string;
  gatewayTxCode?: string;
}

export interface QrRefundRequest {
  refundTxCode: string;
  confirmedExternally?: boolean;
}

export const paymentService = {
  recordCash: (data: CashPaymentRequest) =>
    unwrap<PaymentRecord>(api.post('/payments/cash', data)),
  cancelPayment: (id: number, data: CancelPaymentRequest) =>
    unwrap<PaymentRecord>(api.post(`/payments/${id}/cancel`, data)),
  getQr: (id: number) => unwrap<QrTransaction>(api.get(`/qr/${id}`)),
  createQrForInvoice: (invoiceId: number, feeCollectionIds?: number[]) =>
    unwrap<QrTransaction>(api.post(`/qr/invoice/${invoiceId}`, { feeCollectionIds })),
  createQrForDonation: (donationId: number) =>
    unwrap<QrTransaction>(api.post(`/qr/donation/${donationId}`)),
  // UC042: chỉ luồng người dùng đã đăng nhập (không gửi X-QR-Callback-Token của cổng lên trình duyệt).
  confirmQr: (id: number, data: QrConfirmRequest) =>
    unwrap<QrTransaction>(api.post(`/qr/${id}/confirm`, data)),
  expireQr: (id: number) => unwrap<QrTransaction>(api.post(`/qr/${id}/expire`)),
  resolveQr: (id: number, action: 'APPLY' | 'REFUND') =>
    unwrap<QrTransaction>(api.post(`/qr/${id}/resolve`, { action })),
  confirmQrRefund: (id: number, data: QrRefundRequest) =>
    unwrap<QrTransaction>(api.post(`/qr/${id}/refund`, data)),
};
