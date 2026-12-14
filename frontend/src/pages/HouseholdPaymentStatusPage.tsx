import { useCallback, useEffect, useState } from 'react';
import { feeBatchService, householdPaymentStatusService } from '../services/paymentStatus.service';
import { errorMessage } from '../services/api';
import type {
  FeeBatch,
  HouseholdAggregateStatus,
  HouseholdInvoiceStatus,
  HouseholdPaymentDetail,
  HouseholdPaymentStatusRow,
  UnfinishedQrTransaction,
} from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

const vnd = (value: number) => `${value.toLocaleString('vi-VN')} ₫`;

export function householdStatusLabel(status: HouseholdAggregateStatus): string {
  switch (status) {
    case 'PAID':
      return 'Paid in full';
    case 'PARTIALLY_PAID':
      return 'Partially paid';
    default:
      return 'Nothing paid';
  }
}

export function invoiceStatusLabel(status: HouseholdInvoiceStatus): string {
  switch (status) {
    case 'NOT_CREATED':
      return 'No invoice yet';
    case 'UNPAID':
      return 'Issued, unpaid';
    case 'PARTIALLY_PAID':
      return 'Issued, partially paid';
    case 'PAID':
      return 'Issued, fully paid';
    default:
      return 'Cancelled';
  }
}

function qrStatusLabel(status: UnfinishedQrTransaction['status']): string {
  switch (status) {
    case 'PENDING':
      return 'Pending';
    case 'FAILED':
      return 'Failed';
    case 'EXPIRED':
      return 'Expired';
    case 'NEEDS_PROCESSING':
      return 'Needs processing';
    default:
      return 'Needs refund';
  }
}

function formatDateTime(value: string | null | undefined): string {
  return value ? value.replace('T', ' ').slice(0, 16) : '—';
}

export default function HouseholdPaymentStatusPage() {
  const [batches, setBatches] = useState<FeeBatch[]>([]);
  const [batchId, setBatchId] = useState<number>(0);
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [rows, setRows] = useState<HouseholdPaymentStatusRow[]>([]);
  const [viewedAt, setViewedAt] = useState<string | null>(null);
  const [detail, setDetail] = useState<HouseholdPaymentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  // UC059: ngày chốt + phạm vi quá hạn — UI kiểm ngày chốt rỗng trước khi gọi (luồng 3a).
  const [cutoffDate, setCutoffDate] = useState('');
  const [overdueScope, setOverdueScope] = useState(false);
  const [counts, setCounts] = useState<import('../services/paymentStatus.service').HouseholdCountsView | null>(null);

  async function loadCounts() {
    if (!batchId) return;
    if (overdueScope && !cutoffDate) {
      setError('Cutoff date is required for the overdue scope');
      setCounts(null);
      return;
    }
    setError(null);
    try {
      setCounts(await householdPaymentStatusService.householdCounts(batchId, cutoffDate || undefined));
    } catch (err) {
      setCounts(null);
      setError(errorMessage(err));
    }
  }

  useEffect(() => {
    feeBatchService.list()
      .then((list) => {
        setBatches(list);
        setBatchId(list[0]?.id ?? 0);
      })
      .catch((err) => setError(errorMessage(err)));
  }, []);

  const loadStatus = useCallback(async () => {
    if (!batchId) return;
    setError(null);
    try {
      const view = await householdPaymentStatusService.list(batchId, keyword.trim() || undefined, statusFilter || undefined);
      setRows(view.rows);
      setViewedAt(view.viewedAt);
      setDetail(null);
    } catch (err) {
      setRows([]);
      setViewedAt(null);
      setDetail(null);
      setError(errorMessage(err));
    }
  }, [batchId, keyword, statusFilter]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  async function loadDetail(householdId: number) {
    setError(null);
    try {
      setDetail(await householdPaymentStatusService.detail(batchId, householdId));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="page-title">Household payment status by fee batch</h1>
      {error && <div className="error-box">{error}</div>}

      <div className="panel">
        <div className="form-grid">
          <Field label="Fee batch">
            <select value={batchId} onChange={(e) => setBatchId(Number(e.target.value))}>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}{b.period ? ` (${b.period})` : ''} — {b.status}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Household (apartment / head of household)">
            <input
              placeholder="101 or Nguyen Van A"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </Field>
          <Field label="Aggregate status">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              <option value="NOT_PAID">Nothing paid</option>
              <option value="PARTIALLY_PAID">Partially paid</option>
              <option value="PAID">Paid in full</option>
            </select>
          </Field>
          <button className="btn" type="button" onClick={() => void loadStatus()}>Search</button>
        </div>
        <div className="form-grid">
          <Field label="Cutoff date (ngày chốt)">
            <input type="date" value={cutoffDate} onChange={(e) => setCutoffDate(e.target.value)} />
          </Field>
          <label className="field">
            <input type="checkbox" checked={overdueScope} onChange={(e) => setOverdueScope(e.target.checked)} />{' '}
            Judge overdue as at cutoff date
          </label>
          <button className="btn" type="button" onClick={() => void loadCounts()}>Load household counts</button>
        </div>
        {counts && (
          <p>
            As at {counts.cutoffDate ?? cutoffDate ?? 'today'}: households{' '}
            {counts.totalHouseholds ?? '—'} · paid in full{' '}
            {counts.paidAll ?? '—'} · unpaid{' '}
            {counts.unpaidAll ?? '—'} · unpaid overdue{' '}
            {counts.unpaidOverdue ?? '—'} · unpaid not yet overdue{' '}
            {counts.unpaidNotOverdue ?? '—'}
          </p>
        )}
        {viewedAt && <p className="empty">Data as at {viewedAt}</p>}

        <ResourceTable
          columns={[
            { key: 'apartmentNumber', label: 'Apartment' },
            { key: 'headName', label: 'Head of household' },
            { key: 'requiredVnd', label: 'Required', render: (r) => vnd(r.requiredVnd) },
            { key: 'paidVnd', label: 'Paid', render: (r) => vnd(r.paidVnd) },
            { key: 'outstandingVnd', label: 'Outstanding', render: (r) => vnd(r.outstandingVnd) },
            { key: 'status', label: 'Aggregate status', render: (r) => householdStatusLabel(r.status) },
            { key: 'invoiceStatus', label: 'Invoice', render: (r) => invoiceStatusLabel(r.invoiceStatus) },
          ]}
          rows={rows}
          extraActions={(row) => (
            <button type="button" className="btn small" onClick={() => void loadDetail(row.householdId)}>
              View
            </button>
          )}
        />
      </div>

      {detail && (
        <div className="panel">
          <h2>
            {detail.apartmentNumber} — {detail.headName}
          </h2>
          <p>
            Required: {vnd(detail.requiredVnd)} · Paid: {vnd(detail.paidVnd)} · Outstanding:{' '}
            {vnd(detail.outstandingVnd)} · {householdStatusLabel(detail.status)} · Invoice:{' '}
            {invoiceStatusLabel(detail.invoiceStatus)}
          </p>

          <h3>Fee items</h3>
          <table className="table">
            <thead>
              <tr>
                <th>Fee type</th>
                <th>Required</th>
                <th>Due date</th>
                <th>Status</th>
                <th>Latest effective payment</th>
              </tr>
            </thead>
            <tbody>
              {detail.items.map((item) => (
                <tr key={item.feeCollectionId}>
                  <td>{item.feeTypeName}</td>
                  <td>{vnd(item.requiredVnd)}</td>
                  <td>{item.dueDate ?? '—'}</td>
                  <td>
                    {item.status === 'REPLACED'
                      ? 'Replaced'
                      : item.status === 'PAID'
                        ? 'Paid'
                        : 'Unpaid'}
                    {item.unfinishedQrTransactions.length > 0 && (
                      <span> · QR transaction unfinished</span>
                    )}
                  </td>
                  <td>
                    {item.latestEffectivePayment
                      ? `${item.latestEffectivePayment.method === 'QR' ? 'QR' : 'Cash'} · ${formatDateTime(item.latestEffectivePayment.recordedAt)} · ${
                          item.latestEffectivePayment.method === 'QR'
                            ? item.latestEffectivePayment.gatewayTxCode ?? '—'
                            : item.latestEffectivePayment.recordedBy ?? '—'
                        }`
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {detail.unfinishedQrTransactions.length > 0 && (
            <>
              <h3>Unfinished QR transactions</h3>
              <table className="table">
                <thead>
                  <tr>
                    <th>Gateway transaction code</th>
                    <th>Created at</th>
                    <th>Payment deadline (10 minutes)</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.unfinishedQrTransactions.map((qr) => (
                    <tr key={qr.qrTransactionId}>
                      <td>{qr.gatewayTxCode ?? '—'}</td>
                      <td>{formatDateTime(qr.createdAt)}</td>
                      <td>{formatDateTime(qr.expiresAt)}</td>
                      <td>{vnd(qr.amountVnd)}</td>
                      <td>{qrStatusLabel(qr.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          <h3>Cancelled payment history</h3>
          {detail.cancelledPayments.length === 0 ? (
            <p className="empty">No cancelled payments.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Fee type</th>
                  <th>Method</th>
                  <th>Recorded at</th>
                  <th>Cancellation reason</th>
                  <th>Cancelled by</th>
                  <th>Cancelled at</th>
                </tr>
              </thead>
              <tbody>
                {detail.cancelledPayments.map((p) => (
                  <tr key={`${p.paymentId}-${p.feeCollectionId}`}>
                    <td>{p.feeTypeName}</td>
                    <td>{p.method === 'QR' ? 'QR' : 'Cash'}</td>
                    <td>{formatDateTime(p.recordedAt)}</td>
                    <td>{p.cancelReason ?? '—'}</td>
                    <td>{p.cancelledBy ?? '—'}</td>
                    <td>{formatDateTime(p.cancelledAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
