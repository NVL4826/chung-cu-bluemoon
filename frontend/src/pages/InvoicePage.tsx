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

import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { useAuth } from '../context/AuthContext';
import { Alert, Button, Card, Descriptions, Input, Typography, Table, Checkbox, Modal, Tabs } from 'antd';
const vnd = (value: number) => `${value.toLocaleString('vi-VN')} ₫`;



function formatDateTime(value: string | null | undefined): string {
  return value ? value.replace('T', ' ').slice(0, 19) : '—';
}

export default function InvoicePage() {
  const { t } = useLocale();
  const P = t.pages.invoices;
  const { isAdmin, roles } = useAuth();
  // Cư dân: xem hóa đơn của hộ mình + trả QR; ẩn thao tác quản trị và không gọi API quản trị.
  const residentMode = !isAdmin && roles.includes('USER');
  const capabilityLabel = (capability: string): string => {
    switch (capability) {
      case 'NO_INVOICE': return P.capNoInvoice;
      case 'ONLY_CANCELLED': return P.capOnlyCancelled;
      case 'HAS_ACTIVE_INVOICE': return P.capActiveExists;
      default: return capability;
    }
  };
  const invoiceStatusLabel = (v: string): string => {
    const map: Record<string, string> = {
      UNPAID: P.statusUnpaid, PARTIALLY_PAID: P.statusPartiallyPaid, PAID: P.statusPaid, CANCELLED: P.statusCancelled,
    };
    return map[v] ?? v;
  };
  const batchStatusLabel = (v: string): string => {
    const map: Record<string, string> = {
      DRAFT: t.pages.feeBatches.codeDraft, ISSUED: t.pages.feeBatches.codeIssued,
      CLOSED: t.pages.feeBatches.codeClosed, DRAFT_CANCELLED: t.pages.feeBatches.codeDraftCancelled,
    };
    return map[v] ?? v;
  };
  const paymentStatusLabel = (v: string): string =>
    (v === 'EFFECTIVE' ? P.payEffective : v === 'CANCELLED' ? P.payCancelled : v);
  const qrStatusLabel = (v: string): string => {
    const map: Record<string, string> = {
      PENDING: P.qrPending, NEEDS_PROCESSING: P.qrNeedsProcessing, NEEDS_REFUND: P.qrNeedsRefund, REFUNDED: P.qrRefunded,
    };
    return map[v] ?? v;
  };
  const registrationLabel = (v: string): string => (v === 'REGISTERED' ? P.regRegistered : v);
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
  const [detailTab, setDetailTab] = useState('overview');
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
    if (residentMode) return;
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
  }, [residentMode]);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  const loadCandidates = useCallback(async () => {
    if (residentMode || !createBatchId) {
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
      setDetailTab('overview');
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
      setSuccess(P.created);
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
      setSuccess(P.cancelled);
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
      setSuccess(P.cashRecorded);
      await Promise.all([reloadDetail(detail.id), loadInvoices()]);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function showQr(transaction: QrTransaction) {
    setDetailTab('payment');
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
      setSuccess(P.qrCreated);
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
      setSuccess(P.qrDonationCreated);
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
      setSuccess(P.qrConfirmed);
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
      setSuccess(P.qrResolved);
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
      setSuccess(P.qrExpired);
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
      setSuccess(P.qrRefundConfirmed);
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
      setSuccess(P.paymentCancelled);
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
      <PageHeader title={t.menu.invoices} />
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        title={error}></Alert>}
      {success && <Alert
        type='success'
        showIcon
        style={{
          marginBottom: 14
        }}
        title={success}></Alert>}

      {!residentMode && (
      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>{P.createTitle}</Typography.Title>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label={P.issuedFeeBatch}>
            <AppSelect value={createBatchId || undefined} placeholder={P.selectIssuedFeeBatch} onChange={(e) => setCreateBatchId(Number(e.target.value))}>
              {issuedBatches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}{b.period ? ` (${b.period})` : ''} — {batchStatusLabel(b.status)}</option>
              ))}
            </AppSelect>
          </Field>
          <Field label={P.apartmentNumber}>
            <Input value={apartmentFilter} onChange={(e) => setApartmentFilter(e.target.value)} placeholder={P.snapshotApartment} />
          </Field>
          <Field label={P.headOfHousehold}>
            <Input value={headFilter} onChange={(e) => setHeadFilter(e.target.value)} placeholder={P.snapshotHeadName} />
          </Field>
          <Button onClick={() => void loadCandidates()} htmlType='button' type='primary'>{P.loadCandidates}</Button>
        </div>
        <ResourceTable
          columns={[
            { key: 'snapshotApartmentNumber', label: t.common.apartment },
            { key: 'snapshotHeadName', label: P.headOfHousehold },
            { key: 'capability', label: P.capability, render: (r) => capabilityLabel(r.capability) },
            { key: 'totalDueVnd', label: P.totalDue, render: (r) => vnd(r.totalDueVnd) },
            { key: 'activeItemCount', label: P.activeItems },
            {
              key: 'activeInvoiceCode', label: P.activeInvoice,
              render: (r) => r.activeInvoiceCode ?? '',
            },
          ]}
          rows={candidates}
          extraActions={(row) => (
            <Button
              disabled={!row.canCreate}
              onClick={() => void createInvoice(row)}
              htmlType='button'
              size='small'
              type='primary'>
              {P.createTitle}
            </Button>
          )}
        />
      </Card>
      )}

      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          {!residentMode && (
          <Field label={P.feeBatch}>
            <AppSelect value={filterBatchId} onChange={(e) => setFilterBatchId(Number(e.target.value))}>
              <option value={0}>{P.allFeeBatches}</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}{b.period ? ` (${b.period})` : ''} — {batchStatusLabel(b.status)}</option>
              ))}
            </AppSelect>
          </Field>
          )}
          {!residentMode && (
          <Field label={t.common.household}>
            <AppSelect value={filterHouseholdId} onChange={(e) => setFilterHouseholdId(Number(e.target.value))}>
              <option value={0}>{P.allHouseholds}</option>
              {households.map((h) => (
                <option key={h.id} value={h.id}>{h.householdCode}{h.apartmentNumber ? ` (${h.apartmentNumber})` : ''}</option>
              ))}
            </AppSelect>
          </Field>
          )}
          <Field label={t.common.status}>
            <AppSelect value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="">{P.allStatuses}</option>
              <option value="UNPAID">{P.filterUnpaid}</option>
              <option value="PARTIALLY_PAID">{P.filterPartiallyPaid}</option>
              <option value="PAID">{P.filterPaid}</option>
              <option value="CANCELLED">{P.filterCancelled}</option>
            </AppSelect>
          </Field>
          <Button onClick={() => void loadInvoices()} htmlType='button' type='primary'>{t.common.search}</Button>
        </div>
      </Card>

      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          columns={[
            { key: 'code', label: t.common.code },
            { key: 'householdCode', label: t.common.household },
            { key: 'status', label: t.common.status, render: (r) => invoiceStatusLabel(r.status) },
            { key: 'totalAmount', label: P.total, render: (r) => vnd(r.totalAmount) },
            { key: 'paidAmount', label: P.paid, render: (r) => vnd(r.paidAmount) },
            { key: 'remainingAmount', label: P.remaining, render: (r) => vnd(r.remainingAmount) },
          ]}
          rows={invoices}
          extraActions={(row) => (
            <Button
              onClick={() => void viewInvoice(row.id)}
              htmlType='button'
              size='small'
              type='primary'>{t.common.view}</Button>
          )}
        />
      </Card>

      {detail && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>{P.invoice} {detail.code}</Typography.Title>
          <Tabs
            activeKey={detailTab}
            onChange={setDetailTab}
            items={[
              {
                key: 'overview', label: P.overview,
                children: (
                  <>
                    <Descriptions
                      bordered
                      column={1}
                      size="small"
                      style={{ marginBottom: 12 }}
                      items={[
                        { key: 'code', label: P.invoice, children: detail.code },
                        { key: 'household', label: t.common.household, children: detail.householdCode ?? detail.householdId },
                        { key: 'status', label: t.common.status, children: invoiceStatusLabel(detail.status) },
                        { key: 'total', label: P.total, children: vnd(detail.totalAmount) },
                        { key: 'paid', label: P.paid, children: vnd(detail.paidAmount) },
                        { key: 'remaining', label: P.remaining, children: vnd(detail.remainingAmount) },
                      ]}
                    />
                    {detail.status === 'CANCELLED' && (
                      <Typography.Text type='secondary'>
                        {P.cancelledWord}: {detail.cancelledReason ?? '—'} · {P.byWord} {detail.cancelledBy ?? '—'} ·{' '}
                        {formatDateTime(detail.cancelledAt)}
                      </Typography.Text>
                    )}
          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>{P.unpaidNotInvoiced}</Typography.Title>
          <ResourceTable
            columns={[
              { key: 'feeTypeName', label: P.feeType },
              { key: 'amount', label: t.common.amount, render: (r) => vnd(r.amount) },
              { key: 'dueDate', label: P.dueDate, render: (r) => r.dueDate ?? '' },
            ]}
            rows={detail.unpaidNotInvoicedItems}
          />

                  </>
                ),
              },
              {
                key: 'items', label: P.feeItems,
                children: (
                  <>
          <Table
            columns={[{
              title: P.select,
              key: 'c0',

              render: (_, item) => <>
                <input
                  type="checkbox"
                  aria-label={`Select ${item.feeTypeName ?? item.feeTypeId} item`}
                  checked={selectedItemIds.includes(item.id)}
                  disabled={item.isPaid || item.voided || detail.status === 'CANCELLED'}
                  onChange={(e) => toggleItem(item.id, e.target.checked)}
                />
              </>
            }, {
              title: P.feeType,
              key: 'c1',
              render: (_, item) => <>{item.feeTypeName ?? item.feeTypeId}</>
            }, {
              title: t.common.amount,
              key: 'c2',
              render: (_, item) => <>{vnd(item.amount)}</>
            }, {
              title: P.dueDate,
              key: 'c3',
              render: (_, item) => <>{item.dueDate ?? '—'}</>
            }, {
              title: P.paid,
              key: 'c4',
              render: (_, item) => <>{item.isPaid ? t.common.yes : t.common.no}{item.voided ? P.voided : ''}</>
            }]}
            dataSource={detail.items}
            rowKey={(item, _idx) => item.id}
            pagination={false}
            size='small'
            scroll={{
              x: 'max-content'
            }}></Table>
          <div style={{
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            marginBottom: 12,
            flexWrap: 'wrap'
          }}>
            {!residentMode && (
            <Button
              disabled={selectedItemIds.length === 0 || detail.status === 'CANCELLED'} onClick={() => void recordCash()} htmlType='button'
              type='primary'
            >
              {P.recordCash}
            </Button>
            )}
            <Button
              disabled={selectedItemIds.length === 0 || detail.status === 'CANCELLED'}
              onClick={() => void createQrForInvoice()}
              htmlType='button'>
              {P.createQr}
            </Button>
          </div>

                  </>
                ),
              },
              {
                key: 'payment', label: P.paymentQr,
                children: (
                  <>
          {qr && (
            <Card style={{
              marginBottom: 18
            }}>
              <Typography.Title
                level={3}
                style={{
                  marginTop: 0
                }}>{P.qrPayment}</Typography.Title>
              <Descriptions
                bordered
                column={1}
                size="small"
                style={{ marginBottom: 12 }}
                items={[
                  { key: 'gatewayTxCode', label: P.gatewayTxCode, children: qr.gatewayTxCode ?? '—' },
                  { key: 'amount', label: t.common.amount, children: vnd(qr.amountVnd) },
                  { key: 'status', label: t.common.status, children: qrStatusLabel(qr.status) },
                  { key: 'deadline', label: P.paymentDeadline, children: formatDateTime(qr.expiresAt) },
                ]}
              />
              {qr.status === 'PENDING' && !residentMode && (
                <>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                    gap: 12,
                    alignItems: 'end'
                  }}>
                    <Field label={P.gatewayTxCode}>
                      <Input value={qrGatewayTxCode} onChange={(e) => setQrGatewayTxCode(e.target.value)} />
                    </Field>
                    <Field label={P.paidAt}>
                      <AppDatePicker picker="datetime" value={qrPaidAt} onChange={(e) => setQrPaidAt(e.target.value)} />
                    </Field>
                    <Checkbox
                      checked={qrGatewaySuccess}
                      onChange={(e) => setQrGatewaySuccess(e.target.checked)}>{P.gatewaySucceeded}
                                          </Checkbox>
                  </div>
                  <div style={{
                    display: 'flex',
                    gap: 10,
                    alignItems: 'center',
                    marginBottom: 12,
                    flexWrap: 'wrap'
                  }}>
                    <Button onClick={() => void confirmQr()} htmlType='button' type='primary'>{P.confirmQr}</Button>
                    <Button onClick={() => void expireQr()} htmlType='button'>{P.expireQr}</Button>
                  </div>
                </>
              )}
              {qr.status === 'NEEDS_PROCESSING' && !residentMode && (
                <div style={{
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center',
                  marginBottom: 12,
                  flexWrap: 'wrap'
                }}>
                  <Button onClick={() => void resolveQr('APPLY')} htmlType='button' type='primary'>{P.resolveApplied}</Button>
                  <Button onClick={() => void resolveQr('REFUND')} htmlType='button'>{P.resolveRefund}</Button>
                </div>
              )}
              {qr.status === 'NEEDS_REFUND' && !residentMode && (
                <>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                    gap: 12,
                    alignItems: 'end'
                  }}>
                    <Field label={P.qrRefundTxCode}>
                      <Input value={qrRefundTxCode} onChange={(e) => setQrRefundTxCode(e.target.value)} />
                    </Field>
                    <Checkbox
                      checked={qrRefundConfirmed}
                      onChange={(e) => setQrRefundConfirmed(e.target.checked)}>{P.refundConfirmed}
                                          </Checkbox>
                  </div>
                  <Button onClick={() => void confirmQrRefund()} htmlType='button' type='primary'>{P.confirmRefund}</Button>
                </>
              )}
            </Card>
          )}

          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>{P.recordedPayments}</Typography.Title>
          <Table
            columns={[{
              title: P.method,
              key: 'c0',
              render: (_, payment) => <>{payment.method === 'QR' ? P.qr : P.cash}</>
            }, {
              title: t.common.amount,
              key: 'c1',
              render: (_, payment) => <>{vnd(payment.amountVnd)}</>
            }, {
              title: t.common.status,
              key: 'c2',
              render: (_, payment) => <>{paymentStatusLabel(payment.status)}</>
            }, {
              title: P.recordedAt,
              key: 'c3',
              render: (_, payment) => <>{formatDateTime(payment.recordedAt)}</>
            }, {
              title: P.recordedBy,
              key: 'c4',
              render: (_, payment) => <>{payment.recordedBy ?? '—'}</>
            }, {
              title: P.gatewayRefundCode,
              key: 'c5',
              render: (_, payment) => <>{payment.refundTxCode ?? payment.gatewayTxCode ?? '—'}</>
            }, {
              title: t.common.actions,
              key: 'c6',

              render: (_, payment) => <>
                {payment.status === 'EFFECTIVE' && !residentMode && (
                  <Button
                    onClick={() => {
                      setCancelPaymentId(payment.id);
                      setCancelPaymentForm({ reason: '', refundTxCode: '', refundConfirmed: false });
                    }}
                    htmlType='button'
                    size='small'
                    danger>
                    {P.cancelPayment}
                  </Button>
                )}
              </>
            }]}
            dataSource={detail.payments}
            rowKey={(payment, _idx) => payment.id}
            pagination={false}
            size='small'
            scroll={{
              x: 'max-content'
            }}></Table>
          {detail.payments.length === 0 && <Typography.Text type='secondary'>{P.noPayments}</Typography.Text>}

          {cancelPaymentId !== null && (
            <Modal
              open
              title={P.cancelPaymentTitle.replace('{id}', String(cancelPaymentId))}
              onCancel={() => setCancelPaymentId(null)}
              footer={null}
              destroyOnHidden
            >
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                gap: 12,
                alignItems: 'end'
              }}>
                <Field label={P.cancelPaymentReason}>
                  <Input
                    maxLength={500} value={cancelPaymentForm.reason}
                    onChange={(e) => setCancelPaymentForm({ ...cancelPaymentForm, reason: e.target.value })} required
                  />
                </Field>
                <Field label={P.refundTxCode}>
                  <Input
                    value={cancelPaymentForm.refundTxCode}
                    onChange={(e) => setCancelPaymentForm({ ...cancelPaymentForm, refundTxCode: e.target.value })}
                  />
                </Field>
                <Checkbox
                  checked={cancelPaymentForm.refundConfirmed}
                  onChange={(e) => setCancelPaymentForm({ ...cancelPaymentForm, refundConfirmed: e.target.checked })}>{P.externalRefundConfirmed}
                                  </Checkbox>
              </div>
              <Button onClick={() => void confirmCancelPayment()} htmlType='button' danger>
                {P.confirmCancelPayment}
              </Button>
            </Modal>
          )}

                  </>
                ),
              },
              {
                key: 'donations', label: P.donations,
                children: (
                  <>
          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>{P.householdDonations}</Typography.Title>
          <Table
            columns={[{
              title: P.campaign,
              key: 'c0',
              render: (_, donation) => <>{donation.campaignName ?? donation.campaignId}</>
            }, {
              title: t.common.amount,
              key: 'c1',
              render: (_, donation) => <>{vnd(donation.amountVnd)}</>
            }, {
              title: t.common.status,
              key: 'c2',
              render: (_, donation) => <>{registrationLabel(donation.registrationStatus)}</>
            }, {
              title: P.recordedAt,
              key: 'c3',
              render: (_, donation) => <>{formatDateTime(donation.recordedAt)}</>
            }, {
              title: P.latestQr,
              key: 'c4',

              render: (_, donation) => <>
                {donation.latestQrStatus
                  ? `${qrStatusLabel(donation.latestQrStatus)} · ${donation.latestQrGatewayTxCode ?? '—'}`
                  : '—'}
              </>
            }, {
              title: t.common.actions,
              key: 'c5',

              render: (_, donation) => <>
                {donation.registrationStatus === 'REGISTERED' && (
                  <Button
                    onClick={() => void createQrForDonation(donation.donationId)} htmlType='button'
                    size='small'
                  >
                    {P.createDonationQr}
                  </Button>
                )}
              </>
            }]}
            dataSource={detail.householdDonations}
            rowKey={(donation, _idx) => donation.donationId}
            pagination={false}
            size='small'
            scroll={{
              x: 'max-content'
            }}></Table>
          {detail.householdDonations.length === 0 && <Typography.Text type='secondary'>{P.noDonations}</Typography.Text>}

          {!residentMode && (
          <>
          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>{P.cancelledDonationPayments}</Typography.Title>
          <ResourceTable
            columns={[
              { key: 'campaignName', label: P.campaign },
              { key: 'amountVnd', label: t.common.amount, render: (r) => vnd(r.amountVnd) },
              { key: 'cancelReason', label: P.cancelReason, render: (r) => r.cancelReason ?? '' },
              { key: 'cancelledBy', label: P.cancelledBy, render: (r) => r.cancelledBy ?? '' },
              { key: 'cancelledAt', label: P.cancelledAt, render: (r) => formatDateTime(r.cancelledAt) },
            ]}
            rows={detail.cancelledDonationPayments}
          />
          </>
          )}

                  </>
                ),
              },
              ...(detail.status !== 'CANCELLED' && !residentMode ? [{
                key: 'danger', label: P.dangerZone,
                children: (
                  <>

              <Typography.Title
                level={3}
                style={{
                  marginTop: 0
                }}>{P.cancelInvoiceTitle}</Typography.Title>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                gap: 12,
                alignItems: 'end'
              }}>
                <Field label={P.cancelInvoiceReason}>
                  <Input
                    maxLength={500} value={cancelInvoiceReason}
                    onChange={(e) => setCancelInvoiceReason(e.target.value)} required
                  />
                </Field>
              </div>
              <Button disabled={!cancelInvoiceReason.trim()} onClick={() => void cancelInvoice()} htmlType='button' danger>
                {P.cancelInvoice}
              </Button>
                              </>
                ),
              }] : []),
            ]}
          />
        </Card>
      )}
    </div>
  );
}
