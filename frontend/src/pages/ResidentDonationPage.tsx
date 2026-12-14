import { useCallback, useEffect, useState } from 'react';
import { residentDonationService } from '../services/residentDonation.service';
import { donationCampaignService } from '../services/donation.service';
import { errorMessage, isConflict } from '../services/api';
import type { DonationCampaign, DonationRegistrationView } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { amountInWordsVnd, formatDateDmy } from '../i18n/labels';
import { Alert, Button, Card, Checkbox, Descriptions, Flex, Form, Input, Modal, Spin, Typography } from 'antd';

const MAX_AMOUNT = 1_000_000_000_000;
const money = (value: number | null | undefined) => `${Number(value ?? 0).toLocaleString('vi-VN')} ₫`;

/**
 * UC043 kênh cư dân: hộ mình đăng ký/sửa/huỷ đóng góp tự nguyện theo đợt.
 */
export default function ResidentDonationPage() {
  const { t, locale } = useLocale();
  const R = t.pages.residentDonations;
  const statusLabel = (v: string): string => {
    const map: Record<string, string> = {
      NOT_REGISTERED: R.statusNotRegistered, REGISTERED: R.statusRegistered,
      PAID: R.statusPaid, CANCELLED: R.statusCancelled,
    };
    return map[v] ?? `${t.common.unknown} (${v})`;
  };
  const [campaigns, setCampaigns] = useState<DonationCampaign[]>([]);
  const [campaignId, setCampaignId] = useState(0);
  const [status, setStatus] = useState<DonationRegistrationView | null>(null);
  const [loading, setLoading] = useState(false);
  const [amount, setAmount] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);
  const [amountConfirmed, setAmountConfirmed] = useState(false);
  const [knownVersion, setKnownVersion] = useState<number | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadCampaigns = useCallback(async () => {
    setError(null);
    try {
      const list = await donationCampaignService.listActive();
      setCampaigns(Array.isArray(list) ? list : []);
      setCampaignId((current) => current || list[0]?.id || 0);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void loadCampaigns();
  }, [loadCampaigns]);

  const loadStatus = useCallback(async () => {
    if (!campaignId) return;
    setLoading(true);
    setError(null);
    try {
      const view = await residentDonationService.status(campaignId);
      setStatus(view);
      setAmount(view.amount != null ? String(Math.round(view.amount)) : '');
      setAmountConfirmed(false);
      setAmountError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  // UC043 bước 1-2: chọn đợt là hệ thống hiển thị thông tin đợt + trạng thái ngay.
  useEffect(() => {
    if (campaignId) void loadStatus();
  }, [campaignId, loadStatus]);

  function parseAmount(): number | null {
    const raw = amount.trim();
    if (!/^\d+$/.test(raw)) {
      setAmountError(R.amountInvalid);
      return null;
    }
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value <= 0 || value > MAX_AMOUNT) {
      setAmountError(R.amountInvalid);
      return null;
    }
    setAmountError(null);
    return value;
  }

  async function saveRegister() {
    const value = parseAmount();
    if (value === null) return;
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const saved = await residentDonationService.register(campaignId, value);
      setKnownVersion(saved.version);
      setSuccess(R.registeredNotPaid
        .replace('{amount}', money(value))
        .replace('{words}', amountInWordsVnd(value).toLowerCase()));
      await loadStatus();
    } catch (err) {
      setError(errorMessage(err));
      if (isConflict(err)) await loadStatus();
    } finally {
      setBusy(false);
    }
  }

  async function saveUpdateAmount() {
    if (!status?.donationId) return;
    const value = parseAmount();
    if (value === null) return;
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const saved = await residentDonationService.updateAmount(status.donationId, value, knownVersion);
      setKnownVersion(saved.version);
      setSuccess(R.amountUpdated);
      await loadStatus();
    } catch (err) {
      setError(errorMessage(err));
      if (isConflict(err)) await loadStatus();
    } finally {
      setBusy(false);
    }
  }

  async function executeCancel() {
    if (!status?.donationId) return;
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      await residentDonationService.cancel(status.donationId);
      setSuccess(R.registrationCancelled);
      setKnownVersion(undefined);
      setCancelOpen(false);
      await loadStatus();
    } catch (err) {
      setError(errorMessage(err));
      if (isConflict(err)) await loadStatus();
    } finally {
      setBusy(false);
    }
  }

  const campaign = campaigns.find((c) => c.id === campaignId);
  const registered = status?.status === 'REGISTERED';
  const canRegister = status?.status === 'NOT_REGISTERED' || status?.status === 'CANCELLED';
  const amountNumber = Number(amount || 0);
  const confirmLabel = `${R.confirmAmount.replace('{amount}', money(amountNumber))} (${amountInWordsVnd(amountNumber).toLowerCase()})`;

  const amountField = (
    <Field label={R.yourAmount} error={amountError ?? undefined}>
      <Input
        type="number" step="1" min="1" max={String(MAX_AMOUNT)} value={amount}
        onChange={(e) => { setAmount(e.target.value); setAmountConfirmed(false); setAmountError(null); }}
        required
      />
    </Field>
  );
  const confirmBox = (
    <Checkbox checked={amountConfirmed} onChange={(e) => setAmountConfirmed(e.target.checked)}>
      {confirmLabel}
    </Checkbox>
  );

  return (
    <div>
      <PageHeader
        title={R.title}
        extra={
          <Field label={R.campaign}>
            <AppSelect
              value={campaignId || undefined}
              placeholder={R.selectCampaign}
              onChange={(e) => setCampaignId(Number(e.target.value))}
            >
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.endDate ? ` · ${formatDateDmy(c.endDate, locale)}` : ''}
                </option>
              ))}
            </AppSelect>
          </Field>
        }
      />
      {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}

      {loading && <Spin style={{ display: 'block', marginBottom: 18 }} />}

      {campaign && (
        <Card style={{ marginBottom: 18 }}>
          <Typography.Title level={3} style={{ marginTop: 0 }}>{campaign.name}</Typography.Title>
          <Descriptions bordered size="small" column={2}>
            <Descriptions.Item label={t.pages.donationCampaigns.donationType}>{campaign.donationTypeName ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={t.common.status}>{status ? statusLabel(status.status) : '—'}</Descriptions.Item>
            <Descriptions.Item label={t.pages.donationCampaigns.startDate}>{formatDateDmy(campaign.startDate, locale) || '—'}</Descriptions.Item>
            <Descriptions.Item label={t.pages.donationCampaigns.endDate}>{formatDateDmy(campaign.endDate, locale) || '—'}</Descriptions.Item>
            <Descriptions.Item label={t.pages.donationCampaigns.targetAmount}>
              {campaign.targetAmount ? money(campaign.targetAmount) : '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t.pages.donationCampaigns.donated}>
              {money(campaign.totalDonated ?? 0)} · {campaign.totalDonors ?? 0}
            </Descriptions.Item>
            <Descriptions.Item label={t.common.description} span={2}>{campaign.description ?? '—'}</Descriptions.Item>
            {status && (
              <Descriptions.Item label={R.householdWord} span={2}>
                #{status.householdId}
                {status.amount != null ? ` · ${R.amountWord}: ${money(status.amount)}` : ''}
              </Descriptions.Item>
            )}
          </Descriptions>
          {status?.status === 'REGISTERED' && (
            <Typography.Text type="secondary" style={{ display: 'block', marginTop: 12 }}>{R.nextStepHint}</Typography.Text>
          )}
        </Card>
      )}

      {canRegister && status && (
        <Card style={{ marginBottom: 18 }}>
          <Typography.Title level={2} style={{ marginTop: 0 }}>{R.registerTitle}</Typography.Title>
          <Form layout="vertical" onFinish={() => void saveRegister()} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {amountField}
            {confirmBox}
            <Button disabled={!amountConfirmed || busy} loading={busy} htmlType="submit" type="primary">{R.registerBtn}</Button>
          </Form>
        </Card>
      )}

      {registered && (
        <Card style={{ marginBottom: 18 }}>
          <Typography.Title level={2} style={{ marginTop: 0 }}>{R.updateTitle}</Typography.Title>
          <Form layout="vertical" onFinish={() => void saveUpdateAmount()} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {amountField}
            {confirmBox}
            <Flex gap={8} wrap="wrap">
              <Button disabled={!amountConfirmed || busy} loading={busy} htmlType="submit" type="primary">{R.updateBtn}</Button>
              <Button
                htmlType="button"
                onClick={() => {
                  setAmount(status.amount != null ? String(Math.round(status.amount)) : '');
                  setAmountConfirmed(false);
                  setAmountError(null);
                }}
              >
                {R.discardChanges}
              </Button>
            </Flex>
          </Form>
          <div style={{ marginTop: 16, borderTop: '1px solid var(--ant-color-border-secondary, #d9d9d9)', paddingTop: 12 }}>
            <Button onClick={() => setCancelOpen(true)} htmlType="button" danger type="text">
              {R.cancelRegistration}
            </Button>
          </div>
        </Card>
      )}

      <Modal
        open={cancelOpen}
        title={R.cancelRegistration}
        onOk={() => void executeCancel()}
        onCancel={() => setCancelOpen(false)}
        okText={R.confirmCancellation}
        okType="danger"
        confirmLoading={busy}
        cancelText={t.common.cancel}
        destroyOnHidden
      >
        <Typography.Text>
          {R.cancelBodyDetailed
            .replace('{amount}', money(status?.amount ?? 0))
            .replace('{words}', amountInWordsVnd(status?.amount ?? 0).toLowerCase())
            .replace('{campaign}', status?.campaignName ?? campaign?.name ?? '')}
        </Typography.Text>
      </Modal>

      {status?.status === 'PAID' && (
        <Card style={{ marginBottom: 18 }}>
          <Typography.Text>
            {R.alreadyPaid}
            {status.amount != null ? ` ${money(status.amount)} (${amountInWordsVnd(status.amount).toLowerCase()})` : ''}
          </Typography.Text>
        </Card>
      )}
    </div>
  );
}
