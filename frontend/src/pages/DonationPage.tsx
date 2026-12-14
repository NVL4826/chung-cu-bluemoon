import { useCallback, useEffect, useState } from 'react';
import { donationCampaignService, donationService } from '../services/donation.service';
import { paymentService } from '../services/payment.service';
import { errorMessage } from '../services/api';
import type { Donation, DonationCampaign } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { amountInWordsVnd, formatDateDmy } from '../i18n/labels';
import { Alert, Button, Card, Checkbox, Descriptions, Drawer, Dropdown, Flex, Form, Input, Modal, Tabs, Typography } from 'antd';
import type { MenuProps } from 'antd';
import { DownOutlined } from '@ant-design/icons';

const MAX_AMOUNT = 1_000_000_000_000;
const money = (value: number | null | undefined) => `${Number(value ?? 0).toLocaleString('vi-VN')} ₫`;

export default function DonationPage() {
  const { t, locale } = useLocale();
  const D = t.pages.donations;
  const [items, setItems] = useState<Donation[]>([]);
  const [campaigns, setCampaigns] = useState<DonationCampaign[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingRow, setEditingRow] = useState<Donation | null>(null);
  const [amount, setAmount] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);
  const [amountConfirmed, setAmountConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [unpaidCampaignId, setUnpaidCampaignId] = useState(0);
  const [unpaidFilters, setUnpaidFilters] = useState({ apartmentNumber: '', headName: '' });
  const [appliedUnpaidFilters, setAppliedUnpaidFilters] = useState({ apartmentNumber: '', headName: '' });
  const [unpaidItems, setUnpaidItems] = useState<Donation[]>([]);
  const [pendingCancel, setPendingCancel] = useState<{ id: number; householdCode: string } | null>(null);
  const [payTarget, setPayTarget] = useState<Donation | null>(null);
  const [cancelCashTarget, setCancelCashTarget] = useState<Donation | null>(null);
  const [cancelCashReason, setCancelCashReason] = useState('');

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [allDonations, campaignList] = await Promise.all([
        donationService.listAll(),
        donationCampaignService.listAll(),
      ]);
      setItems(Array.isArray(allDonations) ? allDonations : []);
      setCampaigns(Array.isArray(campaignList) ? campaignList : []);
      const openCampaigns = (Array.isArray(campaignList) ? campaignList : []).filter((c) => !c.status || c.status === 'OPEN');
      setUnpaidCampaignId((current) => current || openCampaigns[0]?.id || campaignList[0]?.id || 0);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const timer = setTimeout(() => setAppliedUnpaidFilters(unpaidFilters), 400);
    return () => clearTimeout(timer);
  }, [unpaidFilters]);

  const loadUnpaid = useCallback(async () => {
    if (!unpaidCampaignId) {
      setUnpaidItems([]);
      return;
    }
    setError(null);
    try {
      setUnpaidItems(await donationService.listRegisteredUnpaid(unpaidCampaignId, {
        ...(appliedUnpaidFilters.apartmentNumber.trim() ? { apartmentNumber: appliedUnpaidFilters.apartmentNumber.trim() } : {}),
        ...(appliedUnpaidFilters.headName.trim() ? { headName: appliedUnpaidFilters.headName.trim() } : {}),
      }));
    } catch (err) {
      setUnpaidItems([]);
      setError(errorMessage(err));
    }
  }, [unpaidCampaignId, appliedUnpaidFilters]);

  // UC044 bước 1-2: chọn đợt là danh sách đã đăng ký chưa nộp tự hiển thị.
  useEffect(() => {
    void loadUnpaid();
  }, [loadUnpaid]);

  function parseAmount(raw: string): number | null {
    if (!/^\d+$/.test(raw.trim())) {
      setAmountError(D.amountInvalidDonation);
      return null;
    }
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value <= 0 || value > MAX_AMOUNT) {
      setAmountError(D.amountInvalidDonation);
      return null;
    }
    setAmountError(null);
    return value;
  }

  async function saveEditAmount() {
    if (!editingId) return;
    const value = parseAmount(amount);
    if (value === null) return;
    if (!amountConfirmed) {
      setError(D.confirmAmountError);
      return;
    }
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      await donationService.update(editingId, {
        householdId: editingRow?.householdId ?? 0,
        donationCampaignId: editingRow?.donationCampaignId ?? 0,
        amount: value,
        donationDate: editingRow?.donationDate,
      });
      setSuccess(t.pages.residentDonations.amountUpdated);
      setEditingId(null);
      setEditingRow(null);
      setFormOpen(false);
      await Promise.all([reload(), loadUnpaid()]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function confirmPayCash() {
    if (!payTarget) return;
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      await donationService.pay(payTarget.id);
      setSuccess(D.cashRecorded);
      setPayTarget(null);
      await Promise.all([reload(), loadUnpaid()]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function confirmCancelCash() {
    if (!cancelCashTarget?.paymentRecordId || !cancelCashReason.trim()) return;
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      await paymentService.cancelPayment(cancelCashTarget.paymentRecordId, { reason: cancelCashReason.trim() });
      setSuccess(D.cancelCashSuccess);
      setCancelCashTarget(null);
      setCancelCashReason('');
      await Promise.all([reload(), loadUnpaid()]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function cancelRegistration(id: number) {
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      await donationService.cancelRegistration(id);
      setSuccess(D.registrationCancelled);
      setPendingCancel(null);
      await Promise.all([reload(), loadUnpaid()]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const registrationLabel = (v: string | null | undefined): string => {
    if (v === 'REGISTERED') return D.statusRegistered;
    if (v === 'PAID') return D.statusPaidDon;
    if (v === 'CANCELLED') return D.statusCancelledDon;
    return v ? `${t.common.unknown} (${v})` : '';
  };

  const householdLabel = (row: Donation): string =>
    [row.householdCode ?? `#${row.householdId}`, row.apartmentNumber ?? '']
      .filter(Boolean)
      .join(' · ');

  const cancelMenuItem = (): MenuProps['items'] => ([
    { key: 'cancel', label: D.cancelRegistrationMenu, danger: true },
  ]);

  function rowActions(row: Donation) {
    if (row.registrationStatus === 'REGISTERED') {
      return (
        <>
          <Button onClick={() => setPayTarget(row)} htmlType="button" size="small" type="primary">{D.recordCash}</Button>
          <Button
            onClick={() => {
              setEditingId(row.id);
              setEditingRow(row);
              setAmount(String(Math.round(row.amount)));
              setAmountConfirmed(false);
              setAmountError(null);
              setFormOpen(true);
            }}
            htmlType="button"
            size="small"
          >
            {D.editAmountOnly}
          </Button>
          <Dropdown
            menu={{
              items: cancelMenuItem(),
              onClick: () => setPendingCancel({ id: row.id, householdCode: row.householdCode ?? '' }),
            }}
            trigger={['click']}
          >
            <Button size="small" htmlType="button">{t.common.moreActions} <DownOutlined /></Button>
          </Dropdown>
        </>
      );
    }
    if (row.registrationStatus === 'PAID' && row.paymentRecordId) {
      return (
        <Button
          onClick={() => { setCancelCashTarget(row); setCancelCashReason(''); }}
          htmlType="button"
          size="small"
          danger
          type="text"
        >
          {D.cancelCashBtn}
        </Button>
      );
    }
    return null;
  }

  const amountNumber = Number(amount || 0);

  return (
    <div>
      <PageHeader title={t.menu.donations} />
      {error && !formOpen && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}

      <Drawer
        title={D.editTitle}
        placement="right"
        open={formOpen}
        onClose={() => { setEditingId(null); setEditingRow(null); setFormOpen(false); }}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={() => { setEditingId(null); setEditingRow(null); setFormOpen(false); }} htmlType="button">{t.common.cancel}</Button>
            <Button type="primary" disabled={!amountConfirmed || busy} loading={busy} onClick={() => void saveEditAmount()}>{t.common.saveChanges}</Button>
          </Flex>
        }
      >
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        {editingRow && (
          <Descriptions column={1} size="small" bordered style={{ marginBottom: 16 }}>
            <Descriptions.Item label={t.common.household}>{householdLabel(editingRow)}</Descriptions.Item>
            <Descriptions.Item label={D.campaign}>{editingRow.campaignName ?? `#${editingRow.donationCampaignId}`}</Descriptions.Item>
            <Descriptions.Item label={t.common.status}>{registrationLabel(editingRow.registrationStatus)}</Descriptions.Item>
          </Descriptions>
        )}
        <Form layout="vertical" onFinish={() => void saveEditAmount()} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Field label={t.common.amount} error={amountError ?? undefined}>
            <Input
              type="number" step="1" min="1" max={String(MAX_AMOUNT)} value={amount}
              onChange={(e) => { setAmount(e.target.value); setAmountConfirmed(false); setAmountError(null); }}
              required
            />
          </Field>
          <Checkbox checked={amountConfirmed} onChange={(e) => setAmountConfirmed(e.target.checked)}>
            {`${D.confirmDonationAmount.replace('{amount}', money(amountNumber))} (${amountInWordsVnd(amountNumber).toLowerCase()})`}
          </Checkbox>
        </Form>
      </Drawer>

      <Tabs
        defaultActiveKey="donations"
        items={[
          {
            key: 'donations', label: D.donationsTab,
            children: (
              <Card style={{ marginBottom: 18 }}>
                <ResourceTable
                  columns={[
                    { key: 'householdCode', label: t.common.household, render: (r) => householdLabel(r) },
                    { key: 'campaignName', label: D.campaign, render: (r) => r.campaignName ?? `#${r.donationCampaignId}` },
                    { key: 'amount', label: t.common.amount, render: (r) => money(r.amount) },
                    { key: 'donationDate', label: t.common.date, render: (r) => formatDateDmy(r.donationDate, locale) },
                    { key: 'registrationStatus', label: t.common.status, render: (r) => registrationLabel(r.registrationStatus) },
                    { key: 'createdBy', label: D.recordedBy, render: (r) => r.createdBy ?? '' },
                  ]}
                  rows={items}
                  extraActions={rowActions}
                />
              </Card>
            ),
          },
          {
            key: 'unpaid', label: D.unpaidTab,
            children: (
              <Card style={{ marginBottom: 18 }}>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                  gap: 12,
                  alignItems: 'end',
                }}>
                  <Field label={D.unpaidCampaign}>
                    <AppSelect value={unpaidCampaignId || undefined} placeholder={D.unpaidCampaign} onChange={(e) => setUnpaidCampaignId(Number(e.target.value))}>
                      {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </AppSelect>
                  </Field>
                  <Field label={D.unpaidApartmentNumber}>
                    <Input aria-label={D.unpaidApartmentNumber} value={unpaidFilters.apartmentNumber} onChange={(e) => setUnpaidFilters({ ...unpaidFilters, apartmentNumber: e.target.value })} />
                  </Field>
                  <Field label={D.unpaidHeadName}>
                    <Input aria-label={D.unpaidHeadName} value={unpaidFilters.headName} onChange={(e) => setUnpaidFilters({ ...unpaidFilters, headName: e.target.value })} />
                  </Field>
                  <Button onClick={() => void loadUnpaid()} htmlType="button">{D.refreshList}</Button>
                </div>
                <ResourceTable
                  columns={[
                    { key: 'householdCode', label: t.common.household, render: (r) => householdLabel(r) },
                    { key: 'apartmentNumber', label: t.common.apartment, render: (r) => r.apartmentNumber ?? '' },
                    { key: 'campaignName', label: D.campaign, render: (r) => r.campaignName ?? `#${r.donationCampaignId}` },
                    { key: 'amount', label: t.common.amount, render: (r) => money(r.amount) },
                    { key: 'registrationStatus', label: t.common.status, render: (r) => registrationLabel(r.registrationStatus) },
                  ]}
                  rows={unpaidItems}
                  extraActions={rowActions}
                />
              </Card>
            ),
          },
        ]}
      />

      <Modal
        open={payTarget !== null}
        title={D.payConfirmTitle}
        onCancel={() => setPayTarget(null)}
        footer={null}
        destroyOnHidden
      >
        {payTarget && (
          <>
            <Descriptions bordered column={1} size="small" style={{ marginBottom: 12 }}>
              <Descriptions.Item label={t.common.household}>{householdLabel(payTarget)}</Descriptions.Item>
              <Descriptions.Item label={D.campaign}>{payTarget.campaignName ?? `#${payTarget.donationCampaignId}`}</Descriptions.Item>
              <Descriptions.Item label={t.common.amount}>{money(payTarget.amount)} ({amountInWordsVnd(payTarget.amount).toLowerCase()})</Descriptions.Item>
            </Descriptions>
            <Flex gap={8}>
              <Button type="primary" loading={busy} disabled={busy} onClick={() => void confirmPayCash()}>{D.payConfirmBtn}</Button>
              <Button onClick={() => setPayTarget(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </>
        )}
      </Modal>

      <Modal
        open={cancelCashTarget !== null}
        title={D.cancelCashTitle}
        onCancel={() => setCancelCashTarget(null)}
        footer={null}
        destroyOnHidden
      >
        {cancelCashTarget && (
          <>
            <Descriptions bordered column={1} size="small" style={{ marginBottom: 12 }}>
              <Descriptions.Item label={t.common.household}>{householdLabel(cancelCashTarget)}</Descriptions.Item>
              <Descriptions.Item label={D.campaign}>{cancelCashTarget.campaignName ?? `#${cancelCashTarget.donationCampaignId}`}</Descriptions.Item>
              <Descriptions.Item label={t.common.amount}>{money(cancelCashTarget.amount)}</Descriptions.Item>
            </Descriptions>
            <Field label={D.cancelReason}>
              <Input
                maxLength={500} value={cancelCashReason}
                onChange={(e) => setCancelCashReason(e.target.value)} required
              />
            </Field>
            <Flex gap={8} style={{ marginTop: 12 }}>
              <Button danger type="primary" disabled={!cancelCashReason.trim() || busy} loading={busy} onClick={() => void confirmCancelCash()}>
                {D.cancelCashBtn}
              </Button>
              <Button onClick={() => setCancelCashTarget(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </>
        )}
      </Modal>

      <Modal
        open={pendingCancel !== null}
        title={D.cancelRegistrationTitle}
        onOk={() => { if (pendingCancel) void cancelRegistration(pendingCancel.id); }}
        onCancel={() => setPendingCancel(null)}
        confirmLoading={busy}
        okText={D.confirmCancellation}
        okType="danger"
        cancelText={t.common.cancel}
        destroyOnHidden
      >
        <Typography.Text>
          {D.cancelBody}{pendingCancel?.householdCode ? D.cancelBodyOf.replace('{code}', pendingCancel.householdCode) : ''}?
        </Typography.Text>
      </Modal>
    </div>
  );
}
