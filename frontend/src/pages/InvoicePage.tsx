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
import { Alert, Button, Card, Descriptions, Input, Typography, Table, Checkbox, Modal, Tabs } from 'antd';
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
      <PageHeader title="Invoices" />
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

      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>Create invoice</Typography.Title>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Issued fee batch">
            <AppSelect value={createBatchId || undefined} placeholder="Select issued fee batch" onChange={(e) => setCreateBatchId(Number(e.target.value))}>
              {issuedBatches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}{b.period ? ` (${b.period})` : ''} — {b.status}</option>
              ))}
            </AppSelect>
          </Field>
          <Field label="Apartment number">
            <Input value={apartmentFilter} onChange={(e) => setApartmentFilter(e.target.value)} placeholder="Snapshot apartment" />
          </Field>
          <Field label="Head of household">
            <Input value={headFilter} onChange={(e) => setHeadFilter(e.target.value)} placeholder="Snapshot head name" />
          </Field>
          <Button onClick={() => void loadCandidates()} htmlType='button' type='primary'>Load candidates</Button>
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
            <Button
              disabled={!row.canCreate}
              onClick={() => void createInvoice(row)}
              htmlType='button'
              size='small'
              type='primary'>
              Create invoice
            </Button>
          )}
        />
      </Card>

      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Fee batch">
            <AppSelect value={filterBatchId} onChange={(e) => setFilterBatchId(Number(e.target.value))}>
              <option value={0}>All fee batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}{b.period ? ` (${b.period})` : ''} — {b.status}</option>
              ))}
            </AppSelect>
          </Field>
          <Field label="Household">
            <AppSelect value={filterHouseholdId} onChange={(e) => setFilterHouseholdId(Number(e.target.value))}>
              <option value={0}>All households</option>
              {households.map((h) => (
                <option key={h.id} value={h.id}>{h.householdCode}{h.apartmentNumber ? ` (${h.apartmentNumber})` : ''}</option>
              ))}
            </AppSelect>
          </Field>
          <Field label="Status">
            <AppSelect value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="">All statuses</option>
              <option value="UNPAID">Unpaid</option>
              <option value="PARTIALLY_PAID">Partially paid</option>
              <option value="PAID">Paid</option>
              <option value="CANCELLED">Cancelled</option>
            </AppSelect>
          </Field>
          <Button onClick={() => void loadInvoices()} htmlType='button' type='primary'>Search</Button>
        </div>
      </Card>

      <Card style={{
        marginBottom: 18
      }}>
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
            <Button
              onClick={() => void viewInvoice(row.id)}
              htmlType='button'
              size='small'
              type='primary'>View</Button>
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
            }}>Invoice {detail.code}</Typography.Title>
          <Tabs
            activeKey={detailTab}
            onChange={setDetailTab}
            items={[
              {
                key: 'overview', label: 'Overview',
                children: (
                  <>
                    <Descriptions
                      bordered
                      column={1}
                      size="small"
                      style={{ marginBottom: 12 }}
                      items={[
                        { key: 'code', label: 'Invoice', children: detail.code },
                        { key: 'household', label: 'Household', children: detail.householdCode ?? detail.householdId },
                        { key: 'status', label: 'Status', children: detail.status },
                        { key: 'total', label: 'Total', children: vnd(detail.totalAmount) },
                        { key: 'paid', label: 'Paid', children: vnd(detail.paidAmount) },
                        { key: 'remaining', label: 'Remaining', children: vnd(detail.remainingAmount) },
                      ]}
                    />
                    {detail.status === 'CANCELLED' && (
                      <Typography.Text type='secondary'>
                        Cancelled: {detail.cancelledReason ?? '—'} · by {detail.cancelledBy ?? '—'} ·{' '}
                        {formatDateTime(detail.cancelledAt)}
                      </Typography.Text>
                    )}
          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>Unpaid items not yet invoiced</Typography.Title>
          <ResourceTable
            columns={[
              { key: 'feeTypeName', label: 'Fee type' },
              { key: 'amount', label: 'Amount', render: (r) => vnd(r.amount) },
              { key: 'dueDate', label: 'Due date', render: (r) => r.dueDate ?? '' },
            ]}
            rows={detail.unpaidNotInvoicedItems}
          />

                  </>
                ),
              },
              {
                key: 'items', label: 'Fee items',
                children: (
                  <>
          <Table
            columns={[{
              title: 'Select',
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
              title: 'Fee type',
              key: 'c1',
              render: (_, item) => <>{item.feeTypeName ?? item.feeTypeId}</>
            }, {
              title: 'Amount',
              key: 'c2',
              render: (_, item) => <>{vnd(item.amount)}</>
            }, {
              title: 'Due date',
              key: 'c3',
              render: (_, item) => <>{item.dueDate ?? '—'}</>
            }, {
              title: 'Paid',
              key: 'c4',
              render: (_, item) => <>{item.isPaid ? 'Yes' : 'No'}{item.voided ? ' (voided)' : ''}</>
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
            <Button
              disabled={selectedItemIds.length === 0 || detail.status === 'CANCELLED'} onClick={() => void recordCash()} htmlType='button'
              type='primary'
            >
              Record cash payment
            </Button>
            <Button
              disabled={selectedItemIds.length === 0 || detail.status === 'CANCELLED'}
              onClick={() => void createQrForInvoice()}
              htmlType='button'>
              Create QR payment
            </Button>
          </div>

                  </>
                ),
              },
              {
                key: 'payment', label: 'Payment / QR',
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
                }}>QR payment</Typography.Title>
              <Descriptions
                bordered
                column={1}
                size="small"
                style={{ marginBottom: 12 }}
                items={[
                  { key: 'gatewayTxCode', label: 'Gateway transaction code', children: qr.gatewayTxCode ?? '—' },
                  { key: 'amount', label: 'Amount', children: vnd(qr.amountVnd) },
                  { key: 'status', label: 'Status', children: qr.status },
                  { key: 'deadline', label: 'Payment deadline (10 minutes)', children: formatDateTime(qr.expiresAt) },
                ]}
              />
              {qr.status === 'PENDING' && (
                <>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                    gap: 12,
                    alignItems: 'end'
                  }}>
                    <Field label="Gateway transaction code">
                      <Input value={qrGatewayTxCode} onChange={(e) => setQrGatewayTxCode(e.target.value)} />
                    </Field>
                    <Field label="Paid at">
                      <AppDatePicker picker="datetime" value={qrPaidAt} onChange={(e) => setQrPaidAt(e.target.value)} />
                    </Field>
                    <Checkbox
                      checked={qrGatewaySuccess}
                      onChange={(e) => setQrGatewaySuccess(e.target.checked)}>Gateway payment succeeded
                                          </Checkbox>
                  </div>
                  <div style={{
                    display: 'flex',
                    gap: 10,
                    alignItems: 'center',
                    marginBottom: 12,
                    flexWrap: 'wrap'
                  }}>
                    <Button onClick={() => void confirmQr()} htmlType='button' type='primary'>Confirm QR payment</Button>
                    <Button onClick={() => void expireQr()} htmlType='button'>Expire QR transaction</Button>
                  </div>
                </>
              )}
              {qr.status === 'NEEDS_PROCESSING' && (
                <div style={{
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center',
                  marginBottom: 12,
                  flexWrap: 'wrap'
                }}>
                  <Button onClick={() => void resolveQr('APPLY')} htmlType='button' type='primary'>Resolve as applied</Button>
                  <Button onClick={() => void resolveQr('REFUND')} htmlType='button'>Resolve as refund</Button>
                </div>
              )}
              {qr.status === 'NEEDS_REFUND' && (
                <>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                    gap: 12,
                    alignItems: 'end'
                  }}>
                    <Field label="QR refund transaction code">
                      <Input value={qrRefundTxCode} onChange={(e) => setQrRefundTxCode(e.target.value)} />
                    </Field>
                    <Checkbox
                      checked={qrRefundConfirmed}
                      onChange={(e) => setQrRefundConfirmed(e.target.checked)}>Refund confirmed externally
                                          </Checkbox>
                  </div>
                  <Button onClick={() => void confirmQrRefund()} htmlType='button' type='primary'>Confirm refund</Button>
                </>
              )}
            </Card>
          )}

          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>Recorded payments</Typography.Title>
          <Table
            columns={[{
              title: 'Method',
              key: 'c0',
              render: (_, payment) => <>{payment.method === 'QR' ? 'QR' : 'Cash'}</>
            }, {
              title: 'Amount',
              key: 'c1',
              render: (_, payment) => <>{vnd(payment.amountVnd)}</>
            }, {
              title: 'Status',
              key: 'c2',
              render: (_, payment) => <>{payment.status}</>
            }, {
              title: 'Recorded at',
              key: 'c3',
              render: (_, payment) => <>{formatDateTime(payment.recordedAt)}</>
            }, {
              title: 'Recorded by',
              key: 'c4',
              render: (_, payment) => <>{payment.recordedBy ?? '—'}</>
            }, {
              title: 'Gateway / refund code',
              key: 'c5',
              render: (_, payment) => <>{payment.refundTxCode ?? payment.gatewayTxCode ?? '—'}</>
            }, {
              title: 'Actions',
              key: 'c6',

              render: (_, payment) => <>
                {payment.status === 'EFFECTIVE' && (
                  <Button
                    onClick={() => {
                      setCancelPaymentId(payment.id);
                      setCancelPaymentForm({ reason: '', refundTxCode: '', refundConfirmed: false });
                    }}
                    htmlType='button'
                    size='small'
                    danger>
                    Cancel payment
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
          {detail.payments.length === 0 && <Typography.Text type='secondary'>No payments recorded.</Typography.Text>}

          {cancelPaymentId !== null && (
            <Modal
              open
              title={`Cancel payment #${cancelPaymentId}`}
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
                <Field label="Cancel payment reason">
                  <Input
                    maxLength={500} value={cancelPaymentForm.reason}
                    onChange={(e) => setCancelPaymentForm({ ...cancelPaymentForm, reason: e.target.value })} required
                  />
                </Field>
                <Field label="Refund transaction code">
                  <Input
                    value={cancelPaymentForm.refundTxCode}
                    onChange={(e) => setCancelPaymentForm({ ...cancelPaymentForm, refundTxCode: e.target.value })}
                  />
                </Field>
                <Checkbox
                  checked={cancelPaymentForm.refundConfirmed}
                  onChange={(e) => setCancelPaymentForm({ ...cancelPaymentForm, refundConfirmed: e.target.checked })}>External refund confirmed
                                  </Checkbox>
              </div>
              <Button onClick={() => void confirmCancelPayment()} htmlType='button' danger>
                Confirm cancel payment
              </Button>
            </Modal>
          )}

                  </>
                ),
              },
              {
                key: 'donations', label: 'Donations',
                children: (
                  <>
          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>Household donations</Typography.Title>
          <Table
            columns={[{
              title: 'Campaign',
              key: 'c0',
              render: (_, donation) => <>{donation.campaignName ?? donation.campaignId}</>
            }, {
              title: 'Amount',
              key: 'c1',
              render: (_, donation) => <>{vnd(donation.amountVnd)}</>
            }, {
              title: 'Status',
              key: 'c2',
              render: (_, donation) => <>{donation.registrationStatus}</>
            }, {
              title: 'Recorded at',
              key: 'c3',
              render: (_, donation) => <>{formatDateTime(donation.recordedAt)}</>
            }, {
              title: 'Latest QR',
              key: 'c4',

              render: (_, donation) => <>
                {donation.latestQrStatus
                  ? `${donation.latestQrStatus} · ${donation.latestQrGatewayTxCode ?? '—'}`
                  : '—'}
              </>
            }, {
              title: 'Actions',
              key: 'c5',

              render: (_, donation) => <>
                {donation.registrationStatus === 'REGISTERED' && (
                  <Button
                    onClick={() => void createQrForDonation(donation.donationId)} htmlType='button'
                    size='small'
                  >
                    Create donation QR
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
          {detail.householdDonations.length === 0 && <Typography.Text type='secondary'>No household donations.</Typography.Text>}

          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>Cancelled donation payments</Typography.Title>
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

                  </>
                ),
              },
              ...(detail.status !== 'CANCELLED' ? [{
                key: 'danger', label: 'Danger zone',
                children: (
                  <>

              <Typography.Title
                level={3}
                style={{
                  marginTop: 0
                }}>Cancel invoice</Typography.Title>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                gap: 12,
                alignItems: 'end'
              }}>
                <Field label="Cancel invoice reason">
                  <Input
                    maxLength={500} value={cancelInvoiceReason}
                    onChange={(e) => setCancelInvoiceReason(e.target.value)} required
                  />
                </Field>
              </div>
              <Button disabled={!cancelInvoiceReason.trim()} onClick={() => void cancelInvoice()} htmlType='button' danger>
                Cancel invoice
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
