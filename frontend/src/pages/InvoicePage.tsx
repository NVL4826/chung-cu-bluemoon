import { useCallback, useEffect, useMemo, useState } from 'react';
import { feeBatchService } from '../services/feeBatch.service';
import { invoiceService } from '../services/invoice.service';
import { paymentService } from '../services/payment.service';
import { householdService } from '../services/household.service';
import { feeCollectionService } from '../services/fee.service';
import { errorMessage } from '../services/api';

import type {
  FeeBatch,
  FeeCollection,
  Household,
  HouseholdDonationView,
  Invoice,
  InvoiceCandidate,
  PaymentRecord,
  QrTransaction,
} from '../types/domain';

import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { useAuth } from '../context/AuthContext';
import { amountInWordsVnd, formatDateDmy, formatPeriod } from '../i18n/labels';
import { Alert, Button, Card, Checkbox, Descriptions, Flex, Input, Modal, QRCode, Table, Tabs, Typography } from 'antd';

const vnd = (value: number | null | undefined) => `${Number(value ?? 0).toLocaleString('vi-VN')} ₫`;

function formatDateTime(value: string | null | undefined): string {
  return value ? value.replace('T', ' ').slice(0, 19) : '—';
}

type ConfirmAction =
  | { kind: 'cash' }
  | { kind: 'qr' }
  | { kind: 'donationQr'; donationId: number; amountVnd: number; label: string };

export default function InvoicePage() {
  const { t, locale } = useLocale();
  const P = t.pages.invoices;
  const { isAdmin, roles } = useAuth();
  // Cư dân: xem hóa đơn của hộ mình + trả QR; ẩn thao tác quản trị và không gọi API quản trị.
  const residentMode = !isAdmin && roles.includes('USER');
  const capabilityLabel = (capability: string): string => {
    switch (capability) {
      case 'NO_INVOICE': return P.capNoInvoice;
      case 'ONLY_CANCELLED': return P.capOnlyCancelled;
      case 'HAS_ACTIVE_INVOICE': return P.capActiveExists;
      default: return `${P.unknownStatus} (${capability})`;
    }
  };
  const invoiceStatusLabel = (v: string): string => {
    const map: Record<string, string> = {
      UNPAID: P.statusUnpaid, PARTIALLY_PAID: P.statusPartiallyPaid, PAID: P.statusPaid, CANCELLED: P.statusCancelled,
    };
    return map[v] ?? `${P.unknownStatus} (${v})`;
  };
  const batchStatusLabel = (v: string): string => {
    const map: Record<string, string> = {
      DRAFT: t.pages.feeBatches.codeDraft, ISSUED: t.pages.feeBatches.codeIssued,
      CLOSED: t.pages.feeBatches.codeClosed, DRAFT_CANCELLED: t.pages.feeBatches.codeDraftCancelled,
    };
    return map[v] ?? `${P.unknownStatus} (${v})`;
  };
  const paymentStatusLabel = (v: string): string => {
    if (v === 'EFFECTIVE') return P.payEffective;
    if (v === 'CANCELLED') return P.payCancelled;
    return `${P.unknownStatus} (${v})`;
  };
  const qrStatusLabel = (v: string): string => {
    const map: Record<string, string> = {
      PENDING: P.qrPending, NEEDS_PROCESSING: P.qrNeedsProcessing, NEEDS_REFUND: P.qrNeedsRefund,
      REFUNDED: P.qrRefunded, FAILED: P.qrFailedStatus, EXPIRED: P.qrExpiredStatus, APPLIED: P.qrAppliedStatus,
    };
    return map[v] ?? `${P.unknownStatus} (${v})`;
  };
  const registrationLabel = (v: string): string => {
    const map: Record<string, string> = {
      REGISTERED: P.regRegistered, PAID: P.paidWord ?? t.pages.fees.paidWord, CANCELLED: P.payCancelled,
    };
    return map[v] ?? `${P.unknownStatus} (${v})`;
  };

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
  const [qrNotice, setQrNotice] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [cancelInvoiceReason, setCancelInvoiceReason] = useState('');
  const [cancelInvoiceConfirmOpen, setCancelInvoiceConfirmOpen] = useState(false);
  const [cancelPaymentTarget, setCancelPaymentTarget] = useState<PaymentRecord | null>(null);
  const [cancelPaymentForm, setCancelPaymentForm] = useState({
    reason: '', refundTxCode: '', refundConfirmed: false,
  });
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [previewCandidate, setPreviewCandidate] = useState<InvoiceCandidate | null>(null);
  const [previewItems, setPreviewItems] = useState<FeeCollection[]>([]);
  const [overviewUnpaid, setOverviewUnpaid] = useState<FeeCollection[]>([]);
  const [overviewDonations, setOverviewDonations] = useState<HouseholdDonationView[]>([]);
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

  // UC040 luồng 2a (cư dân chưa chọn hóa đơn): khoản chưa lập hóa đơn + đóng góp của hộ.
  useEffect(() => {
    if (!residentMode) return;
    let cancelled = false;
    invoiceService.myOverview()
      .then((overview) => {
        if (cancelled) return;
        setOverviewUnpaid(overview.unpaidNotInvoicedItems ?? []);
        setOverviewDonations(overview.householdDonations ?? []);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [residentMode]);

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
  }, [createBatchId, apartmentFilter, headFilter, residentMode]);

  useEffect(() => {
    void loadCandidates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createBatchId]);

  // Đếm ngược hạn QR 10 phút cho cư dân đang chờ kết quả.
  useEffect(() => {
    if (!qr || qr.status !== 'PENDING') return undefined;
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [qr?.id, qr?.status]);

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
      setQrNotice(null);
      setCancelInvoiceReason('');
      setCancelInvoiceConfirmOpen(false);
      setCancelPaymentTarget(null);
      setCancelPaymentForm({ reason: '', refundTxCode: '', refundConfirmed: false });
      setDetailTab('overview');
      await reloadDetail(id);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function openInvoicePreview(candidate: InvoiceCandidate) {
    setPreviewCandidate(candidate);
    setPreviewItems([]);
    setError(null);
    try {
      const all = await feeCollectionService.listByHousehold(candidate.householdId);
      setPreviewItems((Array.isArray(all) ? all : []).filter(
        (c) => c.feeBatchId === createBatchId && !c.voided && !c.isPaid,
      ));
    } catch {
      setPreviewItems([]);
    }
  }

  async function createInvoiceFromPreview() {
    if (!previewCandidate) return;
    setError(null);
    setSuccess(null);
    setActionBusy(true);
    try {
      await invoiceService.create({
        feeBatchId: createBatchId,
        householdId: previewCandidate.householdId,
        batchVersion,
      });
      setSuccess(P.created);
      setPreviewCandidate(null);
      await Promise.all([loadCandidates(), loadInvoices()]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setActionBusy(false);
    }
  }

  async function cancelInvoice() {
    if (!detail) return;
    setError(null);
    setSuccess(null);
    setActionBusy(true);
    try {
      await invoiceService.cancel(detail.id, { reason: cancelInvoiceReason, version: detail.version });
      setSuccess(P.cancelled);
      setCancelInvoiceReason('');
      setCancelInvoiceConfirmOpen(false);
      await Promise.all([reloadDetail(detail.id), loadInvoices()]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setActionBusy(false);
    }
  }

  const selectedItems = useMemo(
    () => (detail?.items ?? []).filter((i) => selectedItemIds.includes(i.id)),
    [detail, selectedItemIds],
  );
  const selectedTotal = useMemo(
    () => selectedItems.reduce((sum, i) => sum + Math.round(i.amount ?? 0), 0),
    [selectedItems],
  );

  async function doRecordCash() {
    if (!detail) return;
    await paymentService.recordCash({ invoiceId: detail.id, feeCollectionIds: selectedItemIds });
    setSuccess(P.cashRecorded);
    await Promise.all([reloadDetail(detail.id), loadInvoices()]);
  }

  async function doCreateQrForInvoice() {
    if (!detail) return;
    const transaction = await paymentService.createQrForInvoice(detail.id, selectedItemIds);
    setQr(transaction);
    setQrNotice(null);
    setDetailTab('payment');
    setSuccess(P.qrCreated);
  }

  async function doCreateQrForDonation(donationId: number) {
    const transaction = await paymentService.createQrForDonation(donationId);
    setQr(transaction);
    setQrNotice(null);
    setDetailTab('payment');
    setSuccess(P.qrDonationCreated);
  }

  async function runConfirmedAction() {
    if (!confirmAction) return;
    setError(null);
    setSuccess(null);
    setActionBusy(true);
    try {
      if (confirmAction.kind === 'cash') await doRecordCash();
      else if (confirmAction.kind === 'qr') await doCreateQrForInvoice();
      else await doCreateQrForDonation(confirmAction.donationId);
      setConfirmAction(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setActionBusy(false);
    }
  }

  async function checkQrResult() {
    if (!qr) return;
    setError(null);
    setQrNotice(null);
    try {
      const fresh = await paymentService.getQr(qr.id);
      setQr(fresh);
      if (fresh.status === 'APPLIED') {
        setQrNotice(P.qrCheckApplied);
        if (detail) await Promise.all([reloadDetail(detail.id), loadInvoices()]);
      } else if (fresh.status !== 'PENDING') {
        setQrNotice(qrStatusLabel(fresh.status));
        if (detail) await Promise.all([reloadDetail(detail.id), loadInvoices()]);
      } else {
        setQrNotice(P.qrCheckStillPending);
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function confirmCancelPayment() {
    if (!detail || !cancelPaymentTarget) return;
    setError(null);
    setSuccess(null);
    setActionBusy(true);
    try {
      await paymentService.cancelPayment(cancelPaymentTarget.id, {
        reason: cancelPaymentForm.reason,
        refundTxCode: cancelPaymentForm.refundTxCode ? cancelPaymentForm.refundTxCode : undefined,
        refundConfirmed: cancelPaymentForm.refundConfirmed,
      });
      setSuccess(P.paymentCancelled);
      setCancelPaymentTarget(null);
      setCancelPaymentForm({ reason: '', refundTxCode: '', refundConfirmed: false });
      await Promise.all([reloadDetail(detail.id), loadInvoices()]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setActionBusy(false);
    }
  }

  function toggleItem(id: number, checked: boolean) {
    setSelectedItemIds((ids) => (checked ? [...ids, id] : ids.filter((i) => i !== id)));
  }

  const confirmTotal = confirmAction?.kind === 'donationQr' ? confirmAction.amountVnd : selectedTotal;
  const confirmLines = confirmAction?.kind === 'donationQr'
    ? [{ label: confirmAction.label, amount: confirmAction.amountVnd }]
    : selectedItems.map((i) => ({ label: i.feeTypeName ?? `#${i.feeTypeId}`, amount: Math.round(i.amount ?? 0) }));
  const qrSecondsLeft = qr?.expiresAt
    ? Math.max(0, Math.floor((new Date(qr.expiresAt).getTime() - nowTick) / 1000))
    : null;
  const cancelQrInvalid = cancelPaymentTarget?.method === 'QR' && (!cancelPaymentForm.reason.trim() || !cancelPaymentForm.refundTxCode.trim() || !cancelPaymentForm.refundConfirmed);
  const cancelCashInvalid = cancelPaymentTarget?.method !== 'QR' && !cancelPaymentForm.reason.trim();

  const unpaidColumns = (withBatch: boolean) => [
    { key: 'feeTypeName', label: P.feeType, render: (r: FeeCollection) => r.feeTypeName ?? `#${r.feeTypeId}` },
    ...(withBatch ? [{ key: 'feeBatchName', label: P.batchCol, render: (r: FeeCollection) => r.feeBatchName ?? (r.feeBatchId ? `#${r.feeBatchId}` : '—') }] : []),
    { key: 'amount', label: t.common.amount, render: (r: FeeCollection) => vnd(r.amount) },
    { key: 'basisDescription', label: t.pages.fees.basis, render: (r: FeeCollection) => r.basisDescription ?? '—' },
    { key: 'dueDate', label: P.dueDate, render: (r: FeeCollection) => formatDateDmy(r.dueDate, locale) || '—' },
  ];

  return (
    <div>
      <PageHeader title={t.menu.invoices} />
      {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && !confirmAction && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}

      <Card style={{ marginBottom: 18 }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end',
        }}>
          {!residentMode && (
            <Field label={P.feeBatch}>
              <AppSelect value={filterBatchId} onChange={(e) => setFilterBatchId(Number(e.target.value))}>
                <option value={0}>{P.allFeeBatches}</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}{b.period ? ` (${formatPeriod(b.period)})` : ''} — {batchStatusLabel(b.status)}</option>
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
              {!residentMode && <option value="CANCELLED">{P.filterCancelled}</option>}
            </AppSelect>
          </Field>
          <Button onClick={() => void loadInvoices()} htmlType="button" type="primary">{t.common.search}</Button>
        </div>
      </Card>

      <Card style={{ marginBottom: 18 }}>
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
            <Button onClick={() => void viewInvoice(row.id)} htmlType="button" size="small" type="primary">{t.common.view}</Button>
          )}
        />
      </Card>

      {residentMode && !detail && (
        <Card style={{ marginBottom: 18 }}>
          <Typography.Title level={3} style={{ marginTop: 0 }}>{P.myUnpaidTitle}</Typography.Title>
          <ResourceTable pagination={false} columns={unpaidColumns(true)} rows={overviewUnpaid} />
          <Typography.Title level={3}>{P.householdDonations}</Typography.Title>
          <ResourceTable
            pagination={false}
            columns={[
              { key: 'campaignName', label: P.campaign, render: (r) => r.campaignName ?? `#${r.campaignId}` },
              { key: 'amountVnd', label: t.common.amount, render: (r) => vnd(r.amountVnd) },
              { key: 'registrationStatus', label: t.common.status, render: (r) => registrationLabel(r.registrationStatus) },
              { key: 'recordedAt', label: P.recordedAt, render: (r) => formatDateTime(r.recordedAt) },
              { key: 'latestQrStatus', label: P.latestQr, render: (r) => (r.latestQrStatus ? qrStatusLabel(r.latestQrStatus) : '—') },
            ]}
            rows={overviewDonations}
          />
          {overviewDonations.length === 0 && <Typography.Text type="secondary">{P.noDonations}</Typography.Text>}
        </Card>
      )}

      {!residentMode && (
        <Card style={{ marginBottom: 18 }}>
          <Typography.Title level={2} style={{ marginTop: 0 }}>{P.createTitle}</Typography.Title>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end',
          }}>
            <Field label={P.issuedFeeBatch}>
              <AppSelect value={createBatchId || undefined} placeholder={P.selectIssuedFeeBatch} onChange={(e) => setCreateBatchId(Number(e.target.value))}>
                {issuedBatches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}{b.period ? ` (${formatPeriod(b.period)})` : ''} — {batchStatusLabel(b.status)}</option>
                ))}
              </AppSelect>
            </Field>
            <Field label={P.apartmentNumber}>
              <Input aria-label={P.apartmentNumber} value={apartmentFilter} onChange={(e) => setApartmentFilter(e.target.value)} placeholder={P.snapshotApartment} />
            </Field>
            <Field label={P.headOfHousehold}>
              <Input aria-label={P.headOfHousehold} value={headFilter} onChange={(e) => setHeadFilter(e.target.value)} placeholder={P.snapshotHeadName} />
            </Field>
            <Button onClick={() => void loadCandidates()} htmlType="button" type="primary">{P.loadCandidates}</Button>
          </div>
          <ResourceTable
            columns={[
              { key: 'snapshotApartmentNumber', label: t.common.apartment },
              { key: 'snapshotHeadName', label: P.headOfHousehold },
              { key: 'capability', label: P.capability, render: (r) => capabilityLabel(r.capability) },
              { key: 'totalDueVnd', label: P.totalDue, render: (r) => vnd(r.totalDueVnd) },
              { key: 'activeItemCount', label: P.activeItems },
              { key: 'activeInvoiceCode', label: P.activeInvoice, render: (r) => r.activeInvoiceCode ?? '' },
            ]}
            rows={candidates}
            extraActions={(row) => (
              <Button disabled={!row.canCreate} onClick={() => void openInvoicePreview(row)} htmlType="button" size="small" type="primary">
                {P.createTitle}
              </Button>
            )}
          />
        </Card>
      )}

      {detail && (
        <Card style={{ marginBottom: 18 }}>
          <Typography.Title level={2} style={{ marginTop: 0 }}>{P.invoice} {detail.code}</Typography.Title>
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
                    {detail.status === 'CANCELLED' && !residentMode && (
                      <Typography.Text type="secondary">
                        {P.cancelledWord}: {detail.cancelledReason ?? '—'} · {P.byWord} {detail.cancelledBy ?? '—'} · {formatDateTime(detail.cancelledAt)}
                      </Typography.Text>
                    )}
                    <Typography.Title level={3} style={{ marginTop: 0 }}>{P.unpaidNotInvoiced}</Typography.Title>
                    <ResourceTable pagination={false} columns={unpaidColumns(true)} rows={detail.unpaidNotInvoicedItems} />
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
                        render: (_: unknown, item: FeeCollection) => (
                          <input
                            type="checkbox"
                            aria-label={P.selectItemAria.replace('{name}', String(item.feeTypeName ?? item.feeTypeId))}
                            checked={selectedItemIds.includes(item.id)}
                            disabled={item.isPaid || item.voided || detail.status === 'CANCELLED'}
                            onChange={(e) => toggleItem(item.id, e.target.checked)}
                          />
                        ),
                      }, {
                        title: P.feeType,
                        key: 'c1',
                        render: (_: unknown, item: FeeCollection) => <>{item.feeTypeName ?? item.feeTypeId}</>,
                      }, {
                        title: t.common.amount,
                        key: 'c2',
                        render: (_: unknown, item: FeeCollection) => <>{vnd(item.amount)}</>,
                      }, {
                        title: P.dueDate,
                        key: 'c3',
                        render: (_: unknown, item: FeeCollection) => <>{formatDateDmy(item.dueDate, locale) || '—'}</>,
                      }, {
                        title: P.paid,
                        key: 'c4',
                        render: (_: unknown, item: FeeCollection) => <>{item.voided ? t.pages.fees.replacedWord : item.isPaid ? t.pages.fees.paidWord : t.pages.fees.unpaidWord}</>,
                      }]}
                      dataSource={detail.items}
                      rowKey={(item) => item.id}
                      pagination={false}
                      size="small"
                      scroll={{ x: 'max-content' }}
                    />
                    <Flex gap={10} align="center" wrap="wrap" style={{ marginTop: 12 }}>
                      {!residentMode && (
                        <Button
                          disabled={selectedItemIds.length === 0 || detail.status === 'CANCELLED'}
                          onClick={() => setConfirmAction({ kind: 'cash' })}
                          htmlType="button"
                          type="primary"
                        >
                          {P.recordCash}
                        </Button>
                      )}
                      {residentMode && (
                        <Button
                          disabled={selectedItemIds.length === 0 || detail.status === 'CANCELLED'}
                          onClick={() => setConfirmAction({ kind: 'qr' })}
                          htmlType="button"
                          type="primary"
                        >
                          {P.createQr}
                        </Button>
                      )}
                      <Typography.Text strong>
                        {P.selectedTotal}: {vnd(selectedTotal)} ({amountInWordsVnd(selectedTotal).toLowerCase()}) · {P.selectedItemsCount.replace('{count}', String(selectedItemIds.length))}
                      </Typography.Text>
                    </Flex>
                  </>
                ),
              },
              {
                key: 'payment', label: P.paymentQr,
                children: (
                  <>
                    {qrNotice && <Alert type="info" showIcon style={{ marginBottom: 12 }} title={qrNotice} />}
                    {qr && (
                      <Card style={{ marginBottom: 18 }}>
                        <Typography.Title level={3} style={{ marginTop: 0 }}>{P.qrPayment}</Typography.Title>
                        {qr.status === 'PENDING' && (
                          <div style={{ textAlign: 'center', marginBottom: 16 }}>
                            <QRCode value={qr.qrPayload ?? qr.gatewayTxCode ?? String(qr.id)} size={180} />
                            <Typography.Paragraph style={{ marginTop: 12 }}>{P.qrScanHint}</Typography.Paragraph>
                            {qrSecondsLeft !== null && (
                              <Typography.Text type="secondary">
                                {P.paymentDeadline}: {formatDateTime(qr.expiresAt)} ({qrSecondsLeft}s)
                              </Typography.Text>
                            )}
                          </div>
                        )}
                        <Descriptions
                          bordered
                          column={1}
                          size="small"
                          style={{ marginBottom: 12 }}
                          items={[
                            ...(residentMode ? [] : [{ key: 'gatewayTxCode', label: P.gatewayTxCode, children: qr.gatewayTxCode ?? '—' }]),
                            { key: 'amount', label: t.common.amount, children: `${vnd(qr.amountVnd)} (${amountInWordsVnd(qr.amountVnd).toLowerCase()})` },
                            { key: 'status', label: t.common.status, children: qr.status === 'PENDING' ? `${qrStatusLabel(qr.status)} — ${P.qrWaiting}` : qrStatusLabel(qr.status) },
                            { key: 'deadline', label: P.paymentDeadline, children: formatDateTime(qr.expiresAt) },
                          ]}
                        />
                        {qr.status === 'PENDING' && (
                          <Button onClick={() => void checkQrResult()} htmlType="button" type="primary">{P.qrCheckResult}</Button>
                        )}
                        {(qr.status === 'NEEDS_PROCESSING' || qr.status === 'NEEDS_REFUND') && (
                          <Alert type="warning" showIcon title={P.qrManualHint} />
                        )}
                      </Card>
                    )}

                    <Typography.Title level={3} style={{ marginTop: 0 }}>{P.recordedPayments}</Typography.Title>
                    <Table
                      columns={[{
                        title: P.method,
                        key: 'c0',
                        render: (_: unknown, payment: PaymentRecord) => <>{payment.method === 'QR' ? P.qr : P.cash}</>,
                      }, {
                        title: t.common.amount,
                        key: 'c1',
                        render: (_: unknown, payment: PaymentRecord) => <>{vnd(payment.amountVnd)}</>,
                      }, {
                        title: t.common.status,
                        key: 'c2',
                        render: (_: unknown, payment: PaymentRecord) => <>{paymentStatusLabel(payment.status)}</>,
                      }, {
                        title: P.recordedAt,
                        key: 'c3',
                        render: (_: unknown, payment: PaymentRecord) => <>{formatDateTime(payment.recordedAt)}</>,
                      }, {
                        title: P.recordedBy,
                        key: 'c4',
                        render: (_: unknown, payment: PaymentRecord) => <>{payment.recordedBy ?? '—'}</>,
                      }, ...(!residentMode ? [{
                        title: P.gatewayCode,
                        key: 'c5',
                        render: (_: unknown, payment: PaymentRecord) => <>{payment.gatewayTxCode ?? '—'}</>,
                      }, {
                        title: P.refundCodeOnly,
                        key: 'c5b',
                        render: (_: unknown, payment: PaymentRecord) => <>{payment.refundTxCode ?? '—'}</>,
                      }] : []), {
                        title: t.common.actions,
                        key: 'c6',
                        render: (_: unknown, payment: PaymentRecord) => (
                          <>
                            {payment.status === 'EFFECTIVE' && !residentMode && (
                              <Button
                                onClick={() => {
                                  setCancelPaymentTarget(payment);
                                  setCancelPaymentForm({ reason: '', refundTxCode: '', refundConfirmed: false });
                                }}
                                htmlType="button"
                                size="small"
                                danger
                              >
                                {P.cancelPayment}
                              </Button>
                            )}
                          </>
                        ),
                      }]}
                      dataSource={detail.payments}
                      rowKey={(payment) => payment.id}
                      pagination={false}
                      size="small"
                      scroll={{ x: 'max-content' }}
                    />
                    {detail.payments.length === 0 && <Typography.Text type="secondary">{P.noPayments}</Typography.Text>}
                  </>
                ),
              },
              {
                key: 'donations', label: P.donations,
                children: (
                  <>
                    <Typography.Title level={3} style={{ marginTop: 0 }}>{P.householdDonations}</Typography.Title>
                    <Table
                      columns={[{
                        title: P.campaign,
                        key: 'c0',
                        render: (_: unknown, donation: HouseholdDonationView) => <>{donation.campaignName ?? donation.campaignId}</>,
                      }, {
                        title: t.common.amount,
                        key: 'c1',
                        render: (_: unknown, donation: HouseholdDonationView) => <>{vnd(donation.amountVnd)}</>,
                      }, {
                        title: t.common.status,
                        key: 'c2',
                        render: (_: unknown, donation: HouseholdDonationView) => <>{registrationLabel(donation.registrationStatus)}</>,
                      }, {
                        title: P.recordedAt,
                        key: 'c3',
                        render: (_: unknown, donation: HouseholdDonationView) => <>{formatDateTime(donation.recordedAt)}</>,
                      }, {
                        title: P.latestQr,
                        key: 'c4',
                        render: (_: unknown, donation: HouseholdDonationView) => (
                          <>
                            {donation.latestQrStatus
                              ? residentMode
                                ? qrStatusLabel(donation.latestQrStatus)
                                : `${qrStatusLabel(donation.latestQrStatus)} · ${donation.latestQrGatewayTxCode ?? '—'}`
                              : '—'}
                          </>
                        ),
                      }, {
                        title: t.common.actions,
                        key: 'c5',
                        render: (_: unknown, donation: HouseholdDonationView) => (
                          <>
                            {residentMode && donation.registrationStatus === 'REGISTERED' && (
                              <Button
                                onClick={() => setConfirmAction({
                                  kind: 'donationQr',
                                  donationId: donation.donationId,
                                  amountVnd: donation.amountVnd,
                                  label: donation.campaignName ?? `#${donation.campaignId}`,
                                })}
                                htmlType="button"
                                size="small"
                              >
                                {P.createDonationQr}
                              </Button>
                            )}
                          </>
                        ),
                      }]}
                      dataSource={detail.householdDonations}
                      rowKey={(donation) => donation.donationId}
                      pagination={false}
                      size="small"
                      scroll={{ x: 'max-content' }}
                    />
                    {detail.householdDonations.length === 0 && <Typography.Text type="secondary">{P.noDonations}</Typography.Text>}

                    {!residentMode && (
                      <>
                        <Typography.Title level={3} style={{ marginTop: 16 }}>{P.cancelledDonationPayments}</Typography.Title>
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
                    <Descriptions bordered column={1} size="small" style={{ marginBottom: 12 }}>
                      <Descriptions.Item label={P.invoice}>{detail.code}</Descriptions.Item>
                      <Descriptions.Item label={t.common.household}>{detail.householdCode ?? detail.householdId}</Descriptions.Item>
                      <Descriptions.Item label={t.common.status}>{invoiceStatusLabel(detail.status)}</Descriptions.Item>
                      <Descriptions.Item label={P.total}>{vnd(detail.totalAmount)}</Descriptions.Item>
                    </Descriptions>
                    <Typography.Text type="danger" style={{ display: 'block', marginBottom: 12 }}>{P.cancelInvoiceConsequences}</Typography.Text>
                    <Field label={P.cancelInvoiceReason}>
                      <Input
                        maxLength={500} value={cancelInvoiceReason}
                        onChange={(e) => setCancelInvoiceReason(e.target.value)} required
                      />
                    </Field>
                    <Button disabled={!cancelInvoiceReason.trim()} onClick={() => setCancelInvoiceConfirmOpen(true)} htmlType="button" danger>
                      {P.cancelInvoice}
                    </Button>
                  </>
                ),
              }] : []),
            ]}
          />
        </Card>
      )}

      <Modal
        open={previewCandidate !== null}
        title={P.createInvoicePreviewTitle}
        onCancel={() => setPreviewCandidate(null)}
        footer={null}
        destroyOnHidden
      >
        {previewCandidate && (
          <>
            <Descriptions bordered column={1} size="small" style={{ marginBottom: 12 }}>
              <Descriptions.Item label={t.common.apartment}>{previewCandidate.snapshotApartmentNumber ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={P.headOfHousehold}>{previewCandidate.snapshotHeadName ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={P.capability}>{capabilityLabel(previewCandidate.capability)}</Descriptions.Item>
            </Descriptions>
            <Table
              size="small"
              pagination={false}
              dataSource={previewItems}
              rowKey={(item) => item.id}
              columns={[
                { title: P.feeType, key: 'feeTypeName', render: (_: unknown, i: FeeCollection) => <>{i.feeTypeName ?? `#${i.feeTypeId}`}</> },
                { title: t.common.amount, key: 'amount', render: (_: unknown, i: FeeCollection) => <>{vnd(i.amount)}</> },
                { title: t.pages.fees.basis, key: 'basis', render: (_: unknown, i: FeeCollection) => <>{i.basisDescription ?? '—'}</> },
                { title: P.dueDate, key: 'dueDate', render: (_: unknown, i: FeeCollection) => <>{formatDateDmy(i.dueDate, locale) || '—'}</> },
              ]}
            />
            <Typography.Text strong style={{ display: 'block', marginTop: 12 }}>
              {P.totalDue}: {vnd(previewCandidate.totalDueVnd)} ({amountInWordsVnd(previewCandidate.totalDueVnd).toLowerCase()})
            </Typography.Text>
            <Flex gap={8} style={{ marginTop: 16 }}>
              <Button type="primary" loading={actionBusy} disabled={actionBusy} onClick={() => void createInvoiceFromPreview()}>{P.confirmCreateInvoice}</Button>
              <Button onClick={() => setPreviewCandidate(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </>
        )}
      </Modal>

      <Modal
        open={confirmAction !== null}
        title={confirmAction?.kind === 'cash' ? P.confirmCashTitle : P.confirmQrTitle}
        onCancel={() => setConfirmAction(null)}
        footer={null}
        destroyOnHidden
      >
        {confirmAction && (
          <>
            <Typography.Paragraph>
              {P.confirmAmountText
                .replace('{action}', confirmAction.kind === 'cash' ? P.actionRecordCash : P.actionCreateQr)
                .replace('{amount}', vnd(confirmTotal))
                .replace('{words}', amountInWordsVnd(confirmTotal).toLowerCase())}
            </Typography.Paragraph>
            <Descriptions column={1} size="small" bordered style={{ marginBottom: 12 }}>
              {confirmLines.map((line, idx) => (
                <Descriptions.Item key={idx} label={line.label}>{vnd(line.amount)}</Descriptions.Item>
              ))}
            </Descriptions>
            <Flex gap={8}>
              <Button type="primary" loading={actionBusy} disabled={actionBusy} onClick={() => void runConfirmedAction()}>
                {confirmAction.kind === 'cash' ? P.confirmCashTitle : P.confirmQrTitle}
              </Button>
              <Button onClick={() => setConfirmAction(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </>
        )}
      </Modal>

      <Modal
        open={cancelInvoiceConfirmOpen && detail !== null}
        title={P.cancelInvoiceTitle}
        onCancel={() => setCancelInvoiceConfirmOpen(false)}
        footer={null}
        destroyOnHidden
      >
        {detail && (
          <>
            <Descriptions bordered column={1} size="small" style={{ marginBottom: 12 }}>
              <Descriptions.Item label={P.invoice}>{detail.code}</Descriptions.Item>
              <Descriptions.Item label={t.common.household}>{detail.householdCode ?? detail.householdId}</Descriptions.Item>
              <Descriptions.Item label={t.common.status}>{invoiceStatusLabel(detail.status)}</Descriptions.Item>
              <Descriptions.Item label={P.total}>{vnd(detail.totalAmount)}</Descriptions.Item>
              <Descriptions.Item label={P.cancelInvoiceReason}>{cancelInvoiceReason}</Descriptions.Item>
            </Descriptions>
            <Typography.Text type="danger" style={{ display: 'block', marginBottom: 16 }}>{P.cancelInvoiceConsequences}</Typography.Text>
            <Flex gap={8}>
              <Button danger type="primary" loading={actionBusy} disabled={actionBusy} onClick={() => void cancelInvoice()}>{P.cancelInvoice}</Button>
              <Button onClick={() => setCancelInvoiceConfirmOpen(false)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </>
        )}
      </Modal>

      {cancelPaymentTarget && (
        <Modal
          open
          title={cancelPaymentTarget.method === 'QR' ? P.cancelQrTitle : P.cancelCashTitle}
          onCancel={() => setCancelPaymentTarget(null)}
          footer={null}
          destroyOnHidden
        >
          <Descriptions bordered column={1} size="small" style={{ marginBottom: 12 }}>
            <Descriptions.Item label={t.common.amount}>{vnd(cancelPaymentTarget.amountVnd)}</Descriptions.Item>
            <Descriptions.Item label={P.method}>{cancelPaymentTarget.method === 'QR' ? P.qr : P.cash}</Descriptions.Item>
            <Descriptions.Item label={P.recordedAt}>{formatDateTime(cancelPaymentTarget.recordedAt)}</Descriptions.Item>
            <Descriptions.Item label={P.recordedBy}>{cancelPaymentTarget.recordedBy ?? '—'}</Descriptions.Item>
            {cancelPaymentTarget.method === 'QR' && (
              <Descriptions.Item label={P.gatewayCode}>{cancelPaymentTarget.gatewayTxCode ?? '—'}</Descriptions.Item>
            )}
          </Descriptions>
          <Typography.Text style={{ display: 'block', marginBottom: 12 }}>
            {cancelPaymentTarget.method === 'QR' ? P.cancelQrHint : P.cancelCashHint}
          </Typography.Text>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Field label={P.cancelPaymentReason}>
              <Input
                maxLength={500} value={cancelPaymentForm.reason}
                onChange={(e) => setCancelPaymentForm({ ...cancelPaymentForm, reason: e.target.value })} required
              />
            </Field>
            {cancelPaymentTarget.method === 'QR' && (
              <>
                <Field label={P.refundTxCode} error={!cancelPaymentForm.refundTxCode.trim() && cancelPaymentForm.reason ? P.refundTxRequired : undefined}>
                  <Input
                    value={cancelPaymentForm.refundTxCode}
                    onChange={(e) => setCancelPaymentForm({ ...cancelPaymentForm, refundTxCode: e.target.value })}
                  />
                </Field>
                <Checkbox
                  checked={cancelPaymentForm.refundConfirmed}
                  onChange={(e) => setCancelPaymentForm({ ...cancelPaymentForm, refundConfirmed: e.target.checked })}
                >
                  {P.externalRefundConfirmed}
                </Checkbox>
              </>
            )}
            <Flex gap={8}>
              <Button
                disabled={cancelQrInvalid || cancelCashInvalid || actionBusy}
                loading={actionBusy}
                onClick={() => void confirmCancelPayment()}
                htmlType="button"
                danger
                type="primary"
              >
                {P.confirmCancelPayment}
              </Button>
              <Button onClick={() => setCancelPaymentTarget(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </div>
        </Modal>
      )}
    </div>
  );
}
