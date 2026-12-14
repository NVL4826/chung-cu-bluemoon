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

import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Input, Typography, Table, Tabs, Checkbox } from 'antd';
const vnd = (value: number) => `${value.toLocaleString('vi-VN')} ₫`;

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
  const { t } = useLocale();
  const P = t.pages.paymentStatus;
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
      setError(P.cutoffRequiredError);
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
      <PageHeader
        title={P.title}
        extra={
          <div style={{ width: 320 }}>
            <Field label={P.feeBatch}>
              <AppSelect value={batchId || undefined} placeholder={P.selectFeeBatch} onChange={(e) => setBatchId(Number(e.target.value))}>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}{b.period ? ` (${b.period})` : ''} — {b.status}
                  </option>
                ))}
              </AppSelect>
            </Field>
          </div>
        }
      />
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        title={error}></Alert>}

      <Card style={{
        marginBottom: 18
      }}>
        <Tabs
          defaultActiveKey="status"
          items={[
            {
              key: 'status', label: P.paymentStatusTab,
              children: (
                <>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label={t.common.household}>
            <Input
              placeholder="101 or Nguyen Van A"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </Field>
          <Field label={P.aggregateStatus}>
            <AppSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">{t.common.all}</option>
              <option value="NOT_PAID">{P.nothingPaid}</option>
              <option value="PARTIALLY_PAID">{P.partiallyPaid}</option>
              <option value="PAID">{P.paidInFull}</option>
            </AppSelect>
          </Field>
          <Button onClick={() => void loadStatus()} htmlType='button' type='primary' style={{ justifySelf: 'start' }}>{t.common.search}</Button>
        </div>
        {viewedAt && <Typography.Text type='secondary'>{P.dataAsAt.replace('{when}', viewedAt)}</Typography.Text>}
        {!batchId && (
          <Typography.Text type='secondary'>
            {batches.length > 0 ? P.selectBatchHint : P.noBatchesHint}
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
            <Button
              onClick={() => void loadDetail(row.householdId)}
              htmlType='button'
              size='small'
              type='primary'>
              View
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
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label={P.cutoffLabel}>
            <AppDatePicker value={cutoffDate} onChange={(e) => setCutoffDate(e.target.value)} />
          </Field>
          <Checkbox checked={overdueScope} onChange={(e) => setOverdueScope(e.target.checked)}>
            {P.judgeOverdue}
          </Checkbox>
          <Button onClick={() => void loadCounts()} htmlType='button' type='primary' style={{ justifySelf: 'start' }}>{P.loadCounts}</Button>
        </div>
        {counts && (
          <p>
            {P.asAt} {counts.cutoffDate ?? cutoffDate ?? P.today}: {P.householdsWord}{' '}
            {counts.totalHouseholds ?? '—'} · {P.paidInFullWord}{' '}
            {counts.paidAll ?? '—'} · {P.unpaidWord}{' '}
            {counts.unpaidAll ?? '—'} · {P.unpaidOverdueWord}{' '}
            {counts.unpaidOverdue ?? '—'} · {P.unpaidNotYetOverdueWord}{' '}
            {counts.unpaidNotOverdue ?? '—'}
          </p>
        )}
                </>
              ),
            },
          ]}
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
            }}>
            {detail.apartmentNumber} — {detail.headName}
          </Typography.Title>
          <p>
            {P.required}: {vnd(detail.requiredVnd)} · {P.paid}: {vnd(detail.paidVnd)} · {P.outstanding}:{' '}
            {vnd(detail.outstandingVnd)} · {householdStatusLabel(detail.status, P)} · {P.invoice}:{' '}
            {invoiceStatusLabel(detail.invoiceStatus, P)}
          </p>

          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>{P.feeItems}</Typography.Title>
          <Table
            columns={[{
              title: P.feeType,
              key: 'c0',
              render: (_, item) => <>{item.feeTypeName}</>
            }, {
              title: P.required,
              key: 'c1',
              render: (_, item) => <>{vnd(item.requiredVnd)}</>
            }, {
              title: P.dueDate,
              key: 'c2',
              render: (_, item) => <>{item.dueDate ?? '—'}</>
            }, {
              title: t.common.status,
              key: 'c3',

              render: (_, item) => <>
                {item.status === 'REPLACED'
                  ? P.replaced
                  : item.status === 'PAID'
                    ? P.paid
                    : P.unpaid}
                {item.unfinishedQrTransactions.length > 0 && (
                  <span>{P.qrUnfinishedSuffix}</span>
                )}
              </>
            }, {
              title: P.latestEffectivePayment,
              key: 'c4',

              render: (_, item) => <>
                {item.latestEffectivePayment
                  ? `${item.latestEffectivePayment.method === 'QR' ? P.qr : P.cash} · ${formatDateTime(item.latestEffectivePayment.recordedAt)} · ${
                      item.latestEffectivePayment.method === 'QR'
                        ? item.latestEffectivePayment.gatewayTxCode ?? '—'
                        : item.latestEffectivePayment.recordedBy ?? '—'
                    }`
                  : '—'}
              </>
            }]}
            dataSource={detail.items}
            rowKey={(item, _idx) => item.feeCollectionId}
            pagination={false}
            size='small'
            scroll={{
              x: 'max-content'
            }}></Table>

          {detail.unfinishedQrTransactions.length > 0 && (
            <>
              <Typography.Title
                level={3}
                style={{
                  marginTop: 0
                }}>{P.unfinishedQr}</Typography.Title>
              <Table
                columns={[{
                  title: P.gatewayTxCode,
                  key: 'c0',
                  render: (_, qr) => <>{qr.gatewayTxCode ?? '—'}</>
                }, {
                  title: P.createdAt,
                  key: 'c1',
                  render: (_, qr) => <>{formatDateTime(qr.createdAt)}</>
                }, {
                  title: P.paymentDeadline,
                  key: 'c2',
                  render: (_, qr) => <>{formatDateTime(qr.expiresAt)}</>
                }, {
                  title: t.common.amount,
                  key: 'c3',
                  render: (_, qr) => <>{vnd(qr.amountVnd)}</>
                }, {
                  title: t.common.status,
                  key: 'c4',
                  render: (_, qr) => <>{qrStatusLabel(qr.status, P)}</>
                }]}
                dataSource={detail.unfinishedQrTransactions}
                rowKey={(qr, _idx) => qr.qrTransactionId}
                pagination={false}
                size='small'
                scroll={{
                  x: 'max-content'
                }}></Table>
            </>
          )}

          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>{P.cancelledPaymentHistory}</Typography.Title>
          {detail.cancelledPayments.length === 0 ? (
            <Typography.Text type='secondary'>{P.noCancelledPayments}</Typography.Text>
          ) : (
            <Table
              columns={[{
                title: P.feeType,
                key: 'c0',
                render: (_, p) => <>{p.feeTypeName}</>
              }, {
                title: t.pages.invoices.method,
                key: 'c1',
                render: (_, p) => <>{p.method === 'QR' ? P.qr : P.cash}</>
              }, {
                title: t.pages.invoices.recordedAt,
                key: 'c2',
                render: (_, p) => <>{formatDateTime(p.recordedAt)}</>
              }, {
                title: P.cancellationReason,
                key: 'c3',
                render: (_, p) => <>{p.cancelReason ?? '—'}</>
              }, {
                title: P.cancelledBy,
                key: 'c4',
                render: (_, p) => <>{p.cancelledBy ?? '—'}</>
              }, {
                title: P.cancelledAt,
                key: 'c5',
                render: (_, p) => <>{formatDateTime(p.cancelledAt)}</>
              }]}
              dataSource={detail.cancelledPayments}
              rowKey={(p, _idx) => `${p.paymentId}-${p.feeCollectionId}`}
              pagination={false}
              size='small'
              scroll={{
                x: 'max-content'
              }}></Table>
          )}
        </Card>
      )}
    </div>
  );
}
