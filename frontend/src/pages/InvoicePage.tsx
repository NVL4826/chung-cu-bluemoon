import { useCallback, useEffect, useState } from 'react';
import { feeBatchService } from '../services/feeBatch.service';
import { invoiceService } from '../services/invoice.service';
import { paymentService } from '../services/payment.service';
import { householdService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type {
  FeeBatch,
  Household,
  Invoice,
  InvoiceCandidate,
  QrTransaction,
} from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

const vnd = (value: number) => `${value.toLocaleString('vi-VN')} ₫`;

function capabilityLabel(capability: string): string {
  switch (capability) {
    case 'NO_INVOICE':
      return 'No invoice yet';
    case 'ONLY_CANCELLED':
      return 'Only cancelled invoices';
    case 'HAS_ACTIVE_INVOICE':
      return 'Active invoice exists';
    default:
      return capability;
  }
}

function formatDateTime(value: string | null | undefined): string {
  return value ? value.replace('T', ' ').slice(0, 19) : '—';
}

export default function InvoicePage() {
  const [batches, setBatches] = useState<FeeBatch[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [createBatchId, setCreateBatchId] = useState(0);
  const [batchVersion, setBatchVersion] = useState<number | undefined>(undefined);
  const [candidates, setCandidates] = useState<InvoiceCandidate[]>([]);
  const [apartmentFilter, setApartmentFilter] = useState('');
  const [headFilter, setHeadFilter] = useState('');

  const [filterBatchId, setFilterBatchId] = useState(0);
  const [filterHouseholdId, setFilterHouseholdId] = useState(0);
  const [filterStatus, setFilterStatus] = useState('');
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  const [detail, setDetail] = useState<Invoice | null>(null);
  const [selectedItemIds, setSelectedItemIds] = useState<number[]>([]);
  const [qr, setQr] = useState<QrTransaction | null>(null);
  const [qrGatewaySuccess, setQrGatewaySuccess] = useState(false);
  const [qrPaidAt, setQrPaidAt] = useState('');
  const [qrGatewayTxCode, setQrGatewayTxCode] = useState('');
  const [qrRefundTxCode, setQrRefundTxCode] = useState('');
  const [qrRefundConfirmed, setQrRefundConfirmed] = useState(false);
  const [cancelInvoiceReason, setCancelInvoiceReason] = useState('');
  const [cancelPaymentId, setCancelPaymentId] = useState<number | null>(null);
  const [cancelPaymentForm, setCancelPaymentForm] = useState({
    reason: '', refundTxCode: '', refundConfirmed: false,
  });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const issuedBatches = batches.filter((b) => b.status === 'ISSUED' || b.status === 'CLOSED');

  const loadInvoices = useCallback(async () => {
    setError(null);
    try {
      setInvoices(await invoiceService.list({
        ...(filterBatchId ? { feeBatchId: filterBatchId } : {}),
        ...(filterHouseholdId ? { householdId: filterHouseholdId } : {}),
        ...(filterStatus ? { status: filterStatus } : {}),
      }));
    } catch (err) {
      setInvoices([]);
      setError(errorMessage(err));
    }
  }, [filterBatchId, filterHouseholdId, filterStatus]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [allBatches, allHouseholds] = await Promise.all([
          feeBatchService.list(),
          householdService.listAll(),
        ]);
        if (cancelled) return;
        setBatches(allBatches);
        setHouseholds(allHouseholds);
        const firstIssued = allBatches.find((b) => b.status === 'ISSUED' || b.status === 'CLOSED');
        setCreateBatchId(firstIssued?.id ?? 0);
      } catch (err) {
        if (!cancelled) setError(errorMessage(err));
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  const loadCandidates = useCallback(async () => {
    if (!createBatchId) {
      setCandidates([]);
      setBatchVersion(undefined);
      return;
    }
    setError(null);
    try {
      const [rows, batch] = await Promise.all([
        invoiceService.candidates(createBatchId, {
          ...(apartmentFilter.trim() ? { apartmentNumber: apartmentFilter.trim() } : {}),
          ...(headFilter.trim() ? { headName: headFilter.trim() } : {}),
        }),
        feeBatchService.getById(createBatchId),
      ]);
      setCandidates(rows);
      setBatchVersion(batch.version);
    } catch (err) {
      setCandidates([]);
      setBatchVersion(undefined);
      setError(errorMessage(err));
    }
  }, [createBatchId, apartmentFilter, headFilter]);

  useEffect(() => {
    void loadCandidates();
    // Chỉ tải lại ứng viên khi đổi đợt; lọc snapshot áp qua nút Load candidates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createBatchId]);

  async function reloadDetail(id: number) {
    const fresh = await invoiceService.getById(id);
    setDetail(fresh);
    setSelectedItemIds(
      fresh.items.filter((i) => !i.isPaid && !i.voided).map((i) => i.id),
    );
    return fresh;
  }

  async function viewInvoice(id: number) {
    setError(null);
    setSuccess(null);
    try {
      setQr(null);
      setCancelInvoiceReason('');
      setCancelPaymentId(null);
      setCancelPaymentForm({ reason: '', refundTxCode: '', refundConfirmed: false });
      await reloadDetail(id);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function createInvoice(candidate: InvoiceCandidate) {
    setError(null);
    setSuccess(null);
    try {
      await invoiceService.create({
        feeBatchId: createBatchId,
        householdId: candidate.householdId,
        batchVersion,
      });
      setSuccess('Invoice created.');
      await Promise.all([loadCandidates(), loadInvoices()]);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function cancelInvoice() {
    if (!detail) return;
    setError(null);
    setSuccess(null);
    try {
      await invoiceService.cancel(detail.id, { reason: cancelInvoiceReason, version: detail.version });
      setSuccess('Invoice cancelled.');
      setCancelInvoiceReason('');
      await Promise.all([reloadDetail(detail.id), loadInvoices()]);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function recordCash() {
    if (!detail) return;
    setError(null);
    setSuccess(null);
    try {
      await paymentService.recordCash({ invoiceId: detail.id, feeCollectionIds: selectedItemIds });
      setSuccess('Cash payment recorded.');
      await Promise.all([reloadDetail(detail.id), loadInvoices()]);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function showQr(transaction: QrTransaction) {
    setQr(transaction);
    setQrGatewayTxCode(transaction.gatewayTxCode ?? '');
    setQrGatewaySuccess(false);
    setQrPaidAt('');
    setQrRefundTxCode('');
    setQrRefundConfirmed(false);
  }

  async function createQrForInvoice() {
    if (!detail) return;
    setError(null);
    setSuccess(null);
    try {
      const transaction = await paymentService.createQrForInvoice(detail.id, selectedItemIds);
      showQr(transaction);
      setSuccess('QR payment created.');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function createQrForDonation(donationId: number) {
    setError(null);
    setSuccess(null);
    try {
      const transaction = await paymentService.createQrForDonation(donationId);
      showQr(transaction);
      setSuccess('QR payment created for the donation.');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function confirmQr() {
    if (!qr) return;
    setError(null);
    setSuccess(null);
    try {
      const transaction = await paymentService.confirmQr(qr.id, {
        gatewaySuccess: qrGatewaySuccess,
        paidAt: qrPaidAt ? qrPaidAt : undefined,
        gatewayTxCode: qrGatewayTxCode ? qrGatewayTxCode : undefined,
      });
      showQr(transaction);
      setSuccess('QR payment confirmed.');
      if (detail) await Promise.all([reloadDetail(detail.id), loadInvoices()]);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function resolveQr(action: 'APPLY' | 'REFUND') {
    if (!qr) return;
    setError(null);
    setSuccess(null);
    try {
      const transaction = await paymentService.resolveQr(qr.id, action);
      showQr(transaction);
      setSuccess('QR transaction resolved.');
      if (detail) await Promise.all([reloadDetail(detail.id), loadInvoices()]);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function expireQr() {
    if (!qr) return;
    setError(null);
    setSuccess(null);
    try {
      const transaction = await paymentService.expireQr(qr.id);
      showQr(transaction);
      setSuccess('QR transaction expired.');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function confirmQrRefund() {
    if (!qr) return;
    setError(null);
    setSuccess(null);
    try {
      const transaction = await paymentService.confirmQrRefund(qr.id, {
        refundTxCode: qrRefundTxCode,
        confirmedExternally: qrRefundConfirmed,
      });
      showQr(transaction);
      setSuccess('QR refund confirmed.');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function confirmCancelPayment() {
    if (!detail || cancelPaymentId === null) return;
    setError(null);
    setSuccess(null);
    try {
      await paymentService.cancelPayment(cancelPaymentId, {
        reason: cancelPaymentForm.reason,
        refundTxCode: cancelPaymentForm.refundTxCode ? cancelPaymentForm.refundTxCode : undefined,
        refundConfirmed: cancelPaymentForm.refundConfirmed,
      });
      setSuccess('Payment recording cancelled.');
      setCancelPaymentId(null);
      setCancelPaymentForm({ reason: '', refundTxCode: '', refundConfirmed: false });
      await Promise.all([reloadDetail(detail.id), loadInvoices()]);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function toggleItem(id: number, checked: boolean) {
    setSelectedItemIds((ids) => (checked ? [...ids, id] : ids.filter((i) => i !== id)));
  }

  return (
    <div>
      <h1 className="page-title">Invoices</h1>
      {error && <div className="error-box">{error}</div>}
      {success && <div className="success-box">{success}</div>}

      <div className="panel">
        <h2>Create invoice</h2>
        <div className="form-grid">
          <Field label="Issued fee batch">
            <select value={createBatchId} onChange={(e) => setCreateBatchId(Number(e.target.value))}>
              {issuedBatches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}{b.period ? ` (${b.period})` : ''} — {b.status}</option>
              ))}
            </select>
          </Field>
          <Field label="Apartment number">
            <input value={apartmentFilter} onChange={(e) => setApartmentFilter(e.target.value)} placeholder="Snapshot apartment" />
          </Field>
          <Field label="Head of household">
            <input value={headFilter} onChange={(e) => setHeadFilter(e.target.value)} placeholder="Snapshot head name" />
          </Field>
          <button className="btn" type="button" onClick={() => void loadCandidates()}>Load candidates</button>
        </div>
        <ResourceTable
          columns={[
            { key: 'snapshotApartmentNumber', label: 'Apartment' },
            { key: 'snapshotHeadName', label: 'Head of household' },
            { key: 'capability', label: 'Capability', render: (r) => capabilityLabel(r.capability) },
            { key: 'totalDueVnd', label: 'Total due', render: (r) => vnd(r.totalDueVnd) },
            { key: 'activeItemCount', label: 'Active items' },
            {
              key: 'activeInvoiceCode', label: 'Active invoice',
              render: (r) => r.activeInvoiceCode ?? '',
            },
          ]}
          rows={candidates}
          extraActions={(row) => (
            <button
              type="button" className="btn small" disabled={!row.canCreate}
              onClick={() => void createInvoice(row)}
            >
              Create invoice
            </button>
          )}
        />
      </div>

      <div className="panel">
        <div className="form-grid">
          <Field label="Fee batch">
            <select value={filterBatchId} onChange={(e) => setFilterBatchId(Number(e.target.value))}>
              <option value={0}>All fee batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}{b.period ? ` (${b.period})` : ''} — {b.status}</option>
              ))}
            </select>
          </Field>
          <Field label="Household">
            <select value={filterHouseholdId} onChange={(e) => setFilterHouseholdId(Number(e.target.value))}>
              <option value={0}>All households</option>
              {households.map((h) => (
                <option key={h.id} value={h.id}>{h.householdCode}{h.apartmentNumber ? ` (${h.apartmentNumber})` : ''}</option>
              ))}
            </select>
          </Field>
          <Field label="Status">
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="">All statuses</option>
              <option value="UNPAID">Unpaid</option>
              <option value="PARTIALLY_PAID">Partially paid</option>
              <option value="PAID">Paid</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </Field>
          <button className="btn" type="button" onClick={() => void loadInvoices()}>Search</button>
        </div>
        <ResourceTable
          columns={[
            { key: 'code', label: 'Code' },
            { key: 'householdCode', label: 'Household' },
            { key: 'status', label: 'Status' },
            { key: 'totalAmount', label: 'Total', render: (r) => vnd(r.totalAmount) },
            { key: 'paidAmount', label: 'Paid', render: (r) => vnd(r.paidAmount) },
            { key: 'remainingAmount', label: 'Remaining', render: (r) => vnd(r.remainingAmount) },
          ]}
          rows={invoices}
          extraActions={(row) => (
            <button type="button" className="btn small" onClick={() => void viewInvoice(row.id)}>View</button>
          )}
        />
      </div>

      {detail && (
        <div className="panel">
          <h2>Invoice {detail.code}</h2>
          <p>
            Household: {detail.householdCode ?? detail.householdId} · Status: {detail.status} · Total:{' '}
            {vnd(detail.totalAmount)} · Paid: {vnd(detail.paidAmount)} · Remaining: {vnd(detail.remainingAmount)}
          </p>
          {detail.status === 'CANCELLED' && (
            <p className="empty">
              Cancelled: {detail.cancelledReason ?? '—'} · by {detail.cancelledBy ?? '—'} ·{' '}
              {formatDateTime(detail.cancelledAt)}
            </p>
          )}

          <h3>Fee items</h3>
          <table className="table">
            <thead>
              <tr>
                <th>Select</th>
                <th>Fee type</th>
                <th>Amount</th>
                <th>Due date</th>
                <th>Paid</th>
              </tr>
            </thead>
            <tbody>
              {detail.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Select ${item.feeTypeName ?? item.feeTypeId} item`}
                      checked={selectedItemIds.includes(item.id)}
                      disabled={item.isPaid || item.voided || detail.status === 'CANCELLED'}
                      onChange={(e) => toggleItem(item.id, e.target.checked)}
                    />
                  </td>
                  <td>{item.feeTypeName ?? item.feeTypeId}</td>
                  <td>{vnd(item.amount)}</td>
                  <td>{item.dueDate ?? '—'}</td>
                  <td>{item.isPaid ? 'Yes' : 'No'}{item.voided ? ' (voided)' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="toolbar">
            <button
              type="button" className="btn" disabled={selectedItemIds.length === 0 || detail.status === 'CANCELLED'}
              onClick={() => void recordCash()}
            >
              Record cash payment
            </button>
            <button
              type="button" className="btn secondary" disabled={selectedItemIds.length === 0 || detail.status === 'CANCELLED'}
              onClick={() => void createQrForInvoice()}
            >
              Create QR payment
            </button>
          </div>

          {qr && (
            <div className="panel">
              <h3>QR payment</h3>
              <table className="table">
                <tbody>
                  <tr><th>Gateway transaction code</th><td>{qr.gatewayTxCode ?? '—'}</td></tr>
                  <tr><th>Amount</th><td>{vnd(qr.amountVnd)}</td></tr>
                  <tr><th>Status</th><td>{qr.status}</td></tr>
                  <tr><th>Payment deadline (10 minutes)</th><td>{formatDateTime(qr.expiresAt)}</td></tr>
                </tbody>
              </table>
              {qr.status === 'PENDING' && (
                <>
                  <div className="form-grid">
                    <Field label="Gateway transaction code">
                      <input value={qrGatewayTxCode} onChange={(e) => setQrGatewayTxCode(e.target.value)} />
                    </Field>
                    <Field label="Paid at">
                      <input type="datetime-local" value={qrPaidAt} onChange={(e) => setQrPaidAt(e.target.value)} />
                    </Field>
                    <label className="checkbox-row">
                      <input type="checkbox" checked={qrGatewaySuccess} onChange={(e) => setQrGatewaySuccess(e.target.checked)} />
                      Gateway payment succeeded
                    </label>
                  </div>
                  <div className="toolbar">
                    <button type="button" className="btn" onClick={() => void confirmQr()}>Confirm QR payment</button>
                    <button type="button" className="btn secondary" onClick={() => void expireQr()}>Expire QR transaction</button>
                  </div>
                </>
              )}
              {qr.status === 'NEEDS_PROCESSING' && (
                <div className="toolbar">
                  <button type="button" className="btn" onClick={() => void resolveQr('APPLY')}>Resolve as applied</button>
                  <button type="button" className="btn secondary" onClick={() => void resolveQr('REFUND')}>Resolve as refund</button>
                </div>
              )}
              {qr.status === 'NEEDS_REFUND' && (
                <>
                  <div className="form-grid">
                    <Field label="QR refund transaction code">
                      <input value={qrRefundTxCode} onChange={(e) => setQrRefundTxCode(e.target.value)} />
                    </Field>
                    <label className="checkbox-row">
                      <input type="checkbox" checked={qrRefundConfirmed} onChange={(e) => setQrRefundConfirmed(e.target.checked)} />
                      Refund confirmed externally
                    </label>
                  </div>
                  <button type="button" className="btn" onClick={() => void confirmQrRefund()}>Confirm refund</button>
                </>
              )}
            </div>
          )}

          <h3>Recorded payments</h3>
          <table className="table">
            <thead>
              <tr>
                <th>Method</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Recorded at</th>
                <th>Recorded by</th>
                <th>Gateway / refund code</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {detail.payments.map((payment) => (
                <tr key={payment.id}>
                  <td>{payment.method === 'QR' ? 'QR' : 'Cash'}</td>
                  <td>{vnd(payment.amountVnd)}</td>
                  <td>{payment.status}</td>
                  <td>{formatDateTime(payment.recordedAt)}</td>
                  <td>{payment.recordedBy ?? '—'}</td>
                  <td>{payment.refundTxCode ?? payment.gatewayTxCode ?? '—'}</td>
                  <td>
                    {payment.status === 'EFFECTIVE' && (
                      <button
                        type="button" className="btn small danger"
                        onClick={() => {
                          setCancelPaymentId(payment.id);
                          setCancelPaymentForm({ reason: '', refundTxCode: '', refundConfirmed: false });
                        }}
                      >
                        Cancel payment
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {detail.payments.length === 0 && <p className="empty">No payments recorded.</p>}

          {cancelPaymentId !== null && (
            <div className="panel">
              <h3>Cancel payment #{cancelPaymentId}</h3>
              <div className="form-grid">
                <Field label="Cancel payment reason">
                  <input
                    maxLength={500} value={cancelPaymentForm.reason}
                    onChange={(e) => setCancelPaymentForm({ ...cancelPaymentForm, reason: e.target.value })} required
                  />
                </Field>
                <Field label="Refund transaction code">
                  <input
                    value={cancelPaymentForm.refundTxCode}
                    onChange={(e) => setCancelPaymentForm({ ...cancelPaymentForm, refundTxCode: e.target.value })}
                  />
                </Field>
                <label className="checkbox-row">
                  <input
                    type="checkbox" checked={cancelPaymentForm.refundConfirmed}
                    onChange={(e) => setCancelPaymentForm({ ...cancelPaymentForm, refundConfirmed: e.target.checked })}
                  />
                  External refund confirmed
                </label>
              </div>
              <button type="button" className="btn danger" onClick={() => void confirmCancelPayment()}>
                Confirm cancel payment
              </button>
            </div>
          )}

          <h3>Unpaid items not yet invoiced</h3>
          <ResourceTable
            columns={[
              { key: 'feeTypeName', label: 'Fee type' },
              { key: 'amount', label: 'Amount', render: (r) => vnd(r.amount) },
              { key: 'dueDate', label: 'Due date', render: (r) => r.dueDate ?? '' },
            ]}
            rows={detail.unpaidNotInvoicedItems}
          />

          <h3>Household donations</h3>
          <table className="table">
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Recorded at</th>
                <th>Latest QR</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {detail.householdDonations.map((donation) => (
                <tr key={donation.donationId}>
                  <td>{donation.campaignName ?? donation.campaignId}</td>
                  <td>{vnd(donation.amountVnd)}</td>
                  <td>{donation.registrationStatus}</td>
                  <td>{formatDateTime(donation.recordedAt)}</td>
                  <td>
                    {donation.latestQrStatus
                      ? `${donation.latestQrStatus} · ${donation.latestQrGatewayTxCode ?? '—'}`
                      : '—'}
                  </td>
                  <td>
                    {donation.registrationStatus === 'REGISTERED' && (
                      <button
                        type="button" className="btn small secondary"
                        onClick={() => void createQrForDonation(donation.donationId)}
                      >
                        Create donation QR
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {detail.householdDonations.length === 0 && <p className="empty">No household donations.</p>}

          <h3>Cancelled donation payments</h3>
          <ResourceTable
            columns={[
              { key: 'campaignName', label: 'Campaign' },
              { key: 'amountVnd', label: 'Amount', render: (r) => vnd(r.amountVnd) },
              { key: 'cancelReason', label: 'Cancel reason', render: (r) => r.cancelReason ?? '' },
              { key: 'cancelledBy', label: 'Cancelled by', render: (r) => r.cancelledBy ?? '' },
              { key: 'cancelledAt', label: 'Cancelled at', render: (r) => formatDateTime(r.cancelledAt) },
            ]}
            rows={detail.cancelledDonationPayments}
          />

          {detail.status !== 'CANCELLED' && (
            <>
              <h3>Cancel invoice</h3>
              <div className="form-grid">
                <Field label="Cancel invoice reason">
                  <input
                    maxLength={500} value={cancelInvoiceReason}
                    onChange={(e) => setCancelInvoiceReason(e.target.value)} required
                  />
                </Field>
              </div>
              <button type="button" className="btn danger" disabled={!cancelInvoiceReason.trim()} onClick={() => void cancelInvoice()}>
                Cancel invoice
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
