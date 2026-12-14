import api, { unwrap } from './api';
import type {
  FeeBatch,
  HouseholdPaymentDetail,
  HouseholdPaymentStatusView,
} from '../types/domain';

/** Danh sách Đợt thu để chọn tra cứu (UC045 là bề mặt vận hành trong một đợt đã phát hành). */
export const feeBatchService = {
  list: () => unwrap<FeeBatch[]>(api.get('/fee-batches')),
};

/**
 * UC045 — Tra cứu tình trạng nộp của hộ trong đợt thu (Ban quản trị): bảng tình trạng nộp
 * theo hộ trong một Đợt thu và chi tiết từng Khoản thu của hộ chọn.
 */
export const householdPaymentStatusService = {
  list: (feeBatchId: number, keyword?: string, status?: string) =>
    unwrap<HouseholdPaymentStatusView>(api.get(`/fee-batches/${feeBatchId}/household-payment-status`, {
      params: {
        ...(keyword ? { keyword } : {}),
        ...(status ? { status } : {}),
      },
    })),
  detail: (feeBatchId: number, householdId: number) =>
    unwrap<HouseholdPaymentDetail>(
      api.get(`/fee-batches/${feeBatchId}/household-payment-status/${householdId}`),
    ),
};
