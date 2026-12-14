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
import { Alert, Button, Card, Input, Typography, Table, Tabs, Checkbox } from 'antd';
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
      <PageHeader
        title="Household payment status by fee batch"
        extra={
          <div style={{ width: 320 }}>
            <Field label="Fee batch">
              <AppSelect value={batchId || undefined} placeholder="Select fee batch" onChange={(e) => setBatchId(Number(e.target.value))}>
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
              key: 'status', label: 'Payment status',
              children: (
                <>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Household">
            <Input
              placeholder="101 or Nguyen Van A"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </Field>
          <Field label="Aggregate status">
            <AppSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              <option value="NOT_PAID">Nothing paid</option>
              <option value="PARTIALLY_PAID">Partially paid</option>
              <option value="PAID">Paid in full</option>
            </AppSelect>
          </Field>
          <Button onClick={() => void loadStatus()} htmlType='button' type='primary' style={{ justifySelf: 'start' }}>Search</Button>
        </div>
        {viewedAt && <Typography.Text type='secondary'>Data as at {viewedAt}</Typography.Text>}
        {!batchId && (
          <Typography.Text type='secondary'>
            {batches.length > 0 ? 'Select a fee batch above to see household payment status.' : 'No fee batches yet — create and issue a fee batch first.'}
          </Typography.Text>
        )}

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
              key: 'counts', label: 'Household counts',
              children: (
                <>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Cutoff date (ngày chốt)">
            <AppDatePicker value={cutoffDate} onChange={(e) => setCutoffDate(e.target.value)} />
          </Field>
          <Checkbox checked={overdueScope} onChange={(e) => setOverdueScope(e.target.checked)}>
            Judge overdue as at cutoff date
          </Checkbox>
          <Button onClick={() => void loadCounts()} htmlType='button' type='primary' style={{ justifySelf: 'start' }}>Load household counts</Button>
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
            Required: {vnd(detail.requiredVnd)} · Paid: {vnd(detail.paidVnd)} · Outstanding:{' '}
            {vnd(detail.outstandingVnd)} · {householdStatusLabel(detail.status)} · Invoice:{' '}
            {invoiceStatusLabel(detail.invoiceStatus)}
          </p>

          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>Fee items</Typography.Title>
          <Table
            columns={[{
              title: 'Fee type',
              key: 'c0',
              render: (_, item) => <>{item.feeTypeName}</>
            }, {
              title: 'Required',
              key: 'c1',
              render: (_, item) => <>{vnd(item.requiredVnd)}</>
            }, {
              title: 'Due date',
              key: 'c2',
              render: (_, item) => <>{item.dueDate ?? '—'}</>
            }, {
              title: 'Status',
              key: 'c3',

              render: (_, item) => <>
                {item.status === 'REPLACED'
                  ? 'Replaced'
                  : item.status === 'PAID'
                    ? 'Paid'
                    : 'Unpaid'}
                {item.unfinishedQrTransactions.length > 0 && (
                  <span> · QR transaction unfinished</span>
                )}
              </>
            }, {
              title: 'Latest effective payment',
              key: 'c4',

              render: (_, item) => <>
                {item.latestEffectivePayment
                  ? `${item.latestEffectivePayment.method === 'QR' ? 'QR' : 'Cash'} · ${formatDateTime(item.latestEffectivePayment.recordedAt)} · ${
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
                }}>Unfinished QR transactions</Typography.Title>
              <Table
                columns={[{
                  title: 'Gateway transaction code',
                  key: 'c0',
                  render: (_, qr) => <>{qr.gatewayTxCode ?? '—'}</>
                }, {
                  title: 'Created at',
                  key: 'c1',
                  render: (_, qr) => <>{formatDateTime(qr.createdAt)}</>
                }, {
                  title: 'Payment deadline (10 minutes)',
                  key: 'c2',
                  render: (_, qr) => <>{formatDateTime(qr.expiresAt)}</>
                }, {
                  title: 'Amount',
                  key: 'c3',
                  render: (_, qr) => <>{vnd(qr.amountVnd)}</>
                }, {
                  title: 'Status',
                  key: 'c4',
                  render: (_, qr) => <>{qrStatusLabel(qr.status)}</>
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
            }}>Cancelled payment history</Typography.Title>
          {detail.cancelledPayments.length === 0 ? (
            <Typography.Text type='secondary'>No cancelled payments.</Typography.Text>
          ) : (
            <Table
              columns={[{
                title: 'Fee type',
                key: 'c0',
                render: (_, p) => <>{p.feeTypeName}</>
              }, {
                title: 'Method',
                key: 'c1',
                render: (_, p) => <>{p.method === 'QR' ? 'QR' : 'Cash'}</>
              }, {
                title: 'Recorded at',
                key: 'c2',
                render: (_, p) => <>{formatDateTime(p.recordedAt)}</>
              }, {
                title: 'Cancellation reason',
                key: 'c3',
                render: (_, p) => <>{p.cancelReason ?? '—'}</>
              }, {
                title: 'Cancelled by',
                key: 'c4',
                render: (_, p) => <>{p.cancelledBy ?? '—'}</>
              }, {
                title: 'Cancelled at',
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
