import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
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

import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { useAuth } from '../context/AuthContext';
import { formatDateDmy, formatPeriod, todayIso } from '../i18n/labels';
import { Alert, Button, Card, Descriptions, Drawer, Flex, Input, Table, Tabs, Typography } from 'antd';

const vnd = (value: number) => `${Number(value ?? 0).toLocaleString('vi-VN')} ₫`;

export function householdStatusLabel(status: HouseholdAggregateStatus, lb: Record<string, string>): string {
  switch (status) {
    case 'PAID':
      return lb.paidInFull;
    case 'PARTIALLY_PAID':
      return lb.partiallyPaid;
    default:
      return lb.nothingPaid;
  }
}

export function invoiceStatusLabel(status: HouseholdInvoiceStatus, lb: Record<string, string>): string {
  switch (status) {
    case 'NOT_CREATED':
      return lb.invNotCreated;
    case 'UNPAID':
      return lb.invUnpaid;
    case 'PARTIALLY_PAID':
      return lb.invPartiallyPaid;
    case 'PAID':
      return lb.invPaid;
    default:
      return lb.invCancelled;
  }
}

function qrStatusLabel(status: UnfinishedQrTransaction['status'], lb: Record<string, string>): string {
  switch (status) {
    case 'PENDING':
      return lb.qrPending;
    case 'FAILED':
      return lb.qrFailed;
    case 'EXPIRED':
      return lb.qrExpired;
    case 'NEEDS_PROCESSING':
      return lb.qrNeedsProcessing;
    default:
      return lb.qrNeedsRefund;
  }
}

function formatDateTime(value: string | null | undefined): string {
  return value ? value.replace('T', ' ').slice(0, 16) : '—';
}

export default function HouseholdPaymentStatusPage() {
  const { t, locale } = useLocale();
  const P = t.pages.paymentStatus;
  const { isAdmin, roles } = useAuth();
  const residentMode = !isAdmin && roles.includes('USER');
  const batchStatusLabel = (v: string): string => {
    const map: Record<string, string> = {
      DRAFT: t.pages.feeBatches.codeDraft, ISSUED: t.pages.feeBatches.codeIssued,
      CLOSED: t.pages.feeBatches.codeClosed, DRAFT_CANCELLED: t.pages.feeBatches.codeDraftCancelled,
    };
    return map[v] ?? `${t.common.unknown} (${v})`;
  };

  const [batches, setBatches] = useState<FeeBatch[]>([]);
  const [batchId, setBatchId] = useState<number>(0);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [rows, setRows] = useState<HouseholdPaymentStatusRow[]>([]);
  const [viewedAt, setViewedAt] = useState<string | null>(null);
  const [detail, setDetail] = useState<HouseholdPaymentDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // UC059: ngày chốt mặc định hôm nay, luôn hiển thị trên kết quả.
  const [cutoffDate, setCutoffDate] = useState(todayIso());
  const [cutoffError, setCutoffError] = useState<string | null>(null);
  const [counts, setCounts] = useState<import('../services/paymentStatus.service').HouseholdCountsView | null>(null);

  async function loadCounts() {
    if (!batchId) return;
    if (!cutoffDate) {
      setCutoffError(P.cutoffRequiredError);
      setCounts(null);
      return;
    }
    setCutoffError(null);
    setError(null);
    try {
      setCounts(await householdPaymentStatusService.householdCounts(batchId, cutoffDate));
    } catch (err) {
      setCounts(null);
      setError(errorMessage(err));
    }
  }

  useEffect(() => {
    feeBatchService.list()
      .then((list) => {
        setBatches((Array.isArray(list) ? list : []).filter((b) => b.status === 'ISSUED' || b.status === 'CLOSED'));
      })
      .catch((err) => setError(errorMessage(err)));
  }, []);

  const loadStatus = useCallback(async () => {
    if (!batchId) return;
    setError(null);
    try {
      const view = await householdPaymentStatusService.list(batchId, appliedKeyword.trim() || undefined, statusFilter || undefined);
      setRows(view.rows);
      setViewedAt(view.viewedAt);
      setDetail(null);
      setDetailOpen(false);
    } catch (err) {
      setRows([]);
      setViewedAt(null);
      setDetail(null);
      setDetailOpen(false);
      setError(errorMessage(err));
    }
  }, [batchId, appliedKeyword, statusFilter]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    const timer = setTimeout(() => setAppliedKeyword(keyword), 400);
    return () => clearTimeout(timer);
  }, [keyword]);

  async function loadDetail(householdId: number) {
    setError(null);
    try {
      setDetail(await householdPaymentStatusService.detail(batchId, householdId));
      setDetailOpen(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (residentMode) {
    return (
      <div>
        <PageHeader title={P.title} />
        <Alert
          type="warning"
          showIcon
          title={P.notIssuedBatchNotice}
          action={<Link to="/invoices"><Button size="small" htmlType="button">{t.menu.invoices}</Button></Link>}
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={P.title}
        extra={
          <div style={{ width: 340 }}>
            <Field label={P.feeBatch}>
              <AppSelect value={batchId || undefined} placeholder={P.selectFeeBatch} onChange={(e) => setBatchId(Number(e.target.value))}>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}{b.period ? ` · ${formatPeriod(b.period)}` : ''} · {batchStatusLabel(b.status)}
                  </option>
                ))}
              </AppSelect>
            </Field>
          </div>
        }
      />
      {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}

      <Card style={{ marginBottom: 18 }}>
        <Tabs
          defaultActiveKey="status"
          items={[
            {
              key: 'status', label: P.paymentStatusTab,
              children: (
                <>
                  <Flex gap={10} align="flex-end" wrap="wrap">
                    <div style={{ minWidth: 220 }}>
                      <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{P.keywordLabel}</Typography.Text>
                      <Input
                        aria-label={P.keywordLabel}
                        placeholder={P.keywordPlaceholder}
                        value={keyword}
                        onChange={(e) => setKeyword(e.target.value)}
                      />
                    </div>
                    <div style={{ minWidth: 200 }}>
                      <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{P.aggregateStatus}</Typography.Text>
                      <AppSelect aria-label={P.aggregateStatus} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                        <option value="">{t.common.all}</option>
                        <option value="NOT_PAID">{P.nothingPaid}</option>
                        <option value="PARTIALLY_PAID">{P.partiallyPaid}</option>
                        <option value="PAID">{P.paidInFull}</option>
                      </AppSelect>
                    </div>
                  </Flex>
                  {viewedAt && (
                    <Typography.Text type="secondary" style={{ display: 'block', marginTop: 12, marginBottom: 8 }}>
                      {P.dataAsAt.replace('{when}', viewedAt)}
                    </Typography.Text>
                  )}
                  {!batchId && (
                    <Typography.Text type="secondary" style={{ display: 'block', marginTop: 12 }}>
                      {batches.length > 0 ? P.selectBatchHint : P.noIssuedBatchesHint}
                    </Typography.Text>
                  )}

                  <ResourceTable
                    columns={[
                      { key: 'apartmentNumber', label: t.common.apartment },
                      { key: 'headName', label: P.headOfHousehold },
                      { key: 'requiredVnd', label: P.required, render: (r) => vnd(r.requiredVnd) },
                      { key: 'paidVnd', label: P.paid, render: (r) => vnd(r.paidVnd) },
                      { key: 'outstandingVnd', label: P.outstanding, render: (r) => vnd(r.outstandingVnd) },
                      { key: 'status', label: P.aggregateStatus, render: (r) => householdStatusLabel(r.status, P) },
                      { key: 'invoiceStatus', label: P.invoice, render: (r) => invoiceStatusLabel(r.invoiceStatus, P) },
                    ]}
                    rows={rows}
                    extraActions={(row) => (
                      <Button onClick={() => void loadDetail(row.householdId)} htmlType="button" size="small" type="primary">
                        {t.common.view}
                      </Button>
                    )}
                  />
                </>
              ),
            },
            {
              key: 'counts', label: P.householdCountsTab,
              children: (
                <>
                  <Flex gap={10} align="flex-end" wrap="wrap">
                    <Field label={P.cutoffLabel} error={cutoffError ?? undefined}>
                      <AppDatePicker value={cutoffDate} onChange={(e) => { setCutoffDate(e.target.value); setCutoffError(null); }} required />
                    </Field>
                    <Button onClick={() => void loadCounts()} htmlType="button" type="primary">{P.loadCounts}</Button>
                  </Flex>
                  {counts && (
                    <div style={{ marginTop: 16 }}>
                      <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
                        {P.asAt} {formatDateDmy(counts.cutoffDate ?? cutoffDate, locale)} · {P.dataAsAt.replace('{when}', counts.viewedAt ?? '—')}
                      </Typography.Text>
                      <Descriptions bordered size="small" column={3}>
                        <Descriptions.Item label={P.householdsWord}>{counts.totalHouseholds ?? '—'}</Descriptions.Item>
                        <Descriptions.Item label={P.paidInFullWord}>{counts.paidAll ?? '—'}</Descriptions.Item>
                        <Descriptions.Item label={P.unpaidWord}>{counts.unpaidAll ?? '—'}</Descriptions.Item>
                        <Descriptions.Item label={P.unpaidOverdueWord}>{counts.unpaidOverdue ?? '—'}</Descriptions.Item>
                        <Descriptions.Item label={P.unpaidNotYetOverdueWord}>{counts.unpaidNotOverdue ?? '—'}</Descriptions.Item>
                      </Descriptions>
                    </div>
                  )}
                </>
              ),
            },
          ]}
        />
      </Card>

      <Drawer
        title={detail ? `${detail.apartmentNumber} — ${detail.headName}` : ''}
        placement="right"
        size={840}
        open={detailOpen && detail !== null}
        onClose={() => setDetailOpen(false)}
        destroyOnHidden
      >
        {detail && (
          <>
            <Descriptions bordered size="small" column={3} style={{ marginBottom: 16 }}>
              <Descriptions.Item label={P.required}>{vnd(detail.requiredVnd)}</Descriptions.Item>
              <Descriptions.Item label={P.paid}>{vnd(detail.paidVnd)}</Descriptions.Item>
              <Descriptions.Item label={P.outstanding}>{vnd(detail.outstandingVnd)}</Descriptions.Item>
              <Descriptions.Item label={P.aggregateStatus}>{householdStatusLabel(detail.status, P)}</Descriptions.Item>
              <Descriptions.Item label={P.invoice}>{invoiceStatusLabel(detail.invoiceStatus, P)}</Descriptions.Item>
            </Descriptions>

            <Typography.Title level={3} style={{ marginTop: 0 }}>{P.feeItems}</Typography.Title>
            <Table
              columns={[{
                title: P.feeType,
                key: 'c0',
                render: (_: unknown, item) => <>{item.feeTypeName}</>,
              }, {
                title: P.required,
                key: 'c1',
                render: (_: unknown, item) => <>{vnd(item.requiredVnd)}</>,
              }, {
                title: P.dueDate,
                key: 'c2',
                render: (_: unknown, item) => <>{formatDateDmy(item.dueDate, locale) || '—'}</>,
              }, {
                title: t.common.status,
                key: 'c3',
                render: (_: unknown, item) => (
                  <>
                    {item.status === 'REPLACED'
                      ? P.replaced
                      : item.status === 'PAID'
                        ? P.paid
                        : P.unpaid}
                  </>
                ),
              }, {
                title: P.qrUnfinishedCol,
                key: 'c3b',
                render: (_: unknown, item) => <>{item.unfinishedQrTransactions.length > 0 ? item.unfinishedQrTransactions.length : '—'}</>,
              }, {
                title: P.latestEffectivePayment,
                key: 'c4',
                render: (_: unknown, item) => (
                  <>
                    {item.latestEffectivePayment ? (
                      <>
                        <div>{item.latestEffectivePayment.method === 'QR' ? P.qr : P.cash} · {formatDateTime(item.latestEffectivePayment.recordedAt)}</div>
                        <div>
                          {item.latestEffectivePayment.method === 'QR'
                            ? `${P.gatewayTxCode}: ${item.latestEffectivePayment.gatewayTxCode ?? '—'}`
                            : `${t.pages.invoices.recordedBy}: ${item.latestEffectivePayment.recordedBy ?? '—'}`}
                        </div>
                      </>
                    ) : '—'}
                  </>
                ),
              }]}
              dataSource={detail.items}
              rowKey={(item) => item.feeCollectionId}
              pagination={false}
              size="small"
              scroll={{ x: 'max-content' }}
            />

            {detail.unfinishedQrTransactions.length > 0 && (
              <>
                <Typography.Title level={3} style={{ marginTop: 16 }}>{P.unfinishedQr}</Typography.Title>
                <Table
                  columns={[{
                    title: P.gatewayTxCode,
                    key: 'c0',
                    render: (_: unknown, qr) => <>{qr.gatewayTxCode ?? '—'}</>,
                  }, {
                    title: P.createdAt,
                    key: 'c1',
                    render: (_: unknown, qr) => <>{formatDateTime(qr.createdAt)}</>,
                  }, {
                    title: P.paymentDeadline,
                    key: 'c2',
                    render: (_: unknown, qr) => <>{formatDateTime(qr.expiresAt)}</>,
                  }, {
                    title: t.common.amount,
                    key: 'c3',
                    render: (_: unknown, qr) => <>{vnd(qr.amountVnd)}</>,
                  }, {
                    title: t.common.status,
                    key: 'c4',
                    render: (_: unknown, qr) => <>{qrStatusLabel(qr.status, P)}</>,
                  }]}
                  dataSource={detail.unfinishedQrTransactions}
                  rowKey={(qr) => qr.qrTransactionId}
                  pagination={false}
                  size="small"
                  scroll={{ x: 'max-content' }}
                />
              </>
            )}

            <Typography.Title level={3} style={{ marginTop: 16 }}>{P.cancelledPaymentHistory}</Typography.Title>
            {detail.cancelledPayments.length === 0 ? (
              <Typography.Text type="secondary">{P.noCancelledPayments}</Typography.Text>
            ) : (
              <Table
                columns={[{
                  title: P.feeType,
                  key: 'c0',
                  render: (_: unknown, p) => <>{p.feeTypeName}</>,
                }, {
                  title: t.common.amount,
                  key: 'c0b',
                  render: (_: unknown, p) => <>{vnd(p.amountVnd ?? 0)}</>,
                }, {
                  title: t.pages.invoices.method,
                  key: 'c1',
                  render: (_: unknown, p) => <>{p.method === 'QR' ? P.qr : P.cash}</>,
                }, {
                  title: t.pages.invoices.recordedAt,
                  key: 'c2',
                  render: (_: unknown, p) => <>{formatDateTime(p.recordedAt)}</>,
                }, {
                  title: P.cancellationReason,
                  key: 'c3',
                  render: (_: unknown, p) => <>{p.cancelReason ?? '—'}</>,
                }, {
                  title: P.cancelledBy,
                  key: 'c4',
                  render: (_: unknown, p) => <>{p.cancelledBy ?? '—'}</>,
                }, {
                  title: P.cancelledAt,
                  key: 'c5',
                  render: (_: unknown, p) => <>{formatDateTime(p.cancelledAt)}</>,
                }]}
                dataSource={detail.cancelledPayments}
                rowKey={(p) => `${p.paymentId}-${p.feeCollectionId}`}
                pagination={false}
                size="small"
                scroll={{ x: 'max-content' }}
              />
            )}
          </>
        )}
      </Drawer>
    </div>
  );
}
