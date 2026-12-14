import { useCallback, useEffect, useState } from 'react';
import { residentDonationService } from '../services/residentDonation.service';
import { donationCampaignService } from '../services/donation.service';
import { errorMessage, isConflict } from '../services/api';
import type { DonationCampaign, DonationRegistrationView } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Form, Input, Modal, Typography, Checkbox } from 'antd';

/**
 * UC043 kênh cư dân: hộ mình đăng ký/sửa/huỷ đóng góp tự nguyện theo đợt, giữ bước xác
 * nhận số tiền như trang BQT. Backend yêu cầu role RESIDENT trong khi tài khoản cư dân
 * hiện mang USER (chốt ở đợt FE-6) — trang nối đúng contract, chờ backend nới quyền.
 */
export default function ResidentDonationPage() {
  const { t } = useLocale();
  const statusLabel = (v: string): string => {
    const map: Record<string, string> = {
      NOT_REGISTERED: t.pages.residentDonations.statusNotRegistered, REGISTERED: t.pages.residentDonations.statusRegistered, PAID: t.pages.residentDonations.statusPaid,
    };
    return map[v] ?? v;
  };
  const [campaigns, setCampaigns] = useState<DonationCampaign[]>([]);
  const [campaignId, setCampaignId] = useState(0);
  const [status, setStatus] = useState<DonationRegistrationView | null>(null);
  const [amount, setAmount] = useState('');
  const [amountConfirmed, setAmountConfirmed] = useState(false);
  const [knownVersion, setKnownVersion] = useState<number | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  const loadCampaigns = useCallback(async () => {
    setError(null);
    try {
      const list = await donationCampaignService.listActive();
      setCampaigns(list);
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
    setError(null);
    try {
      const view = await residentDonationService.status(campaignId);
      setStatus(view);
      setAmount(view.amount != null ? String(view.amount) : '');
      setAmountConfirmed(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [campaignId]);

  async function saveRegister() {
    setError(null);
    setSuccess(null);
    try {
      const saved = await residentDonationService.register(campaignId, Math.round(Number(amount)));
      setKnownVersion(saved.version);
      setSuccess(t.pages.residentDonations.registered);
      await loadStatus();
    } catch (err) {
      setError(errorMessage(err));
      if (isConflict(err)) await loadStatus();
    }
  }

  async function saveUpdateAmount() {
    if (!status?.donationId) return;
    setError(null);
    setSuccess(null);
    try {
      const saved = await residentDonationService.updateAmount(
        status.donationId, Math.round(Number(amount)), knownVersion,
      );
      setKnownVersion(saved.version);
      setSuccess(t.pages.residentDonations.amountUpdated);
      await loadStatus();
    } catch (err) {
      setError(errorMessage(err));
      if (isConflict(err)) await loadStatus();
    }
  }

  async function executeCancel() {
    if (!status?.donationId) return;
    setError(null);
    setSuccess(null);
    try {
      await residentDonationService.cancel(status.donationId);
      setSuccess(t.pages.residentDonations.registrationCancelled);
      setKnownVersion(undefined);
      await loadStatus();
    } catch (err) {
      setError(errorMessage(err));
      if (isConflict(err)) await loadStatus();
    }
  }

  const registered = status?.status === 'REGISTERED';
  const confirmLabel = t.pages.residentDonations.confirmAmount.replace('{amount}', Number(amount || 0).toLocaleString('vi-VN'));

  return (
    <div>
      <PageHeader
        title={t.pages.residentDonations.title}
        extra={
          <>
            <Field label={t.pages.residentDonations.campaign}>
              <AppSelect
                value={campaignId || undefined}
                placeholder={t.pages.residentDonations.selectCampaign}
                onChange={(e) => { setCampaignId(Number(e.target.value)); setStatus(null); }}
              >
                {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </AppSelect>
            </Field>
            <Button onClick={() => void loadStatus()} htmlType='button' type='primary'>
              {t.pages.residentDonations.loadStatus}
            </Button>
          </>
        }
      />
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

      {status && (
        <Typography.Text type='secondary' style={{ display: 'block', marginBottom: 18 }}>
          {t.pages.residentDonations.campaign}: {status.campaignName} · {t.pages.residentDonations.householdWord} #{status.householdId} · {t.common.status}: {statusLabel(status.status)}
          {status.amount != null ? ` · ${t.pages.residentDonations.amountWord}: ${Number(status.amount).toLocaleString('vi-VN')} VND` : ''}
        </Typography.Text>
      )}

      {status?.status === 'NOT_REGISTERED' && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>{t.pages.residentDonations.registerTitle}</Typography.Title>
          <Form layout="vertical" onFinish={() => void saveRegister()} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label={t.pages.residentDonations.yourAmount}>
              <Input
                type="number" step="1" min="0" value={amount}
                onChange={(e) => { setAmount(e.target.value); setAmountConfirmed(false); }}
                required
              />
            </Field>
            <Checkbox checked={amountConfirmed} onChange={(e) => setAmountConfirmed(e.target.checked)}>
              {confirmLabel}
            </Checkbox>
            <Button disabled={!amountConfirmed} htmlType='submit' type='primary'>{t.pages.residentDonations.registerBtn}</Button>
          </Form>
        </Card>
      )}

      {registered && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>{t.pages.residentDonations.updateTitle}</Typography.Title>
          <Form layout="vertical" onFinish={() => void saveUpdateAmount()} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label={t.pages.residentDonations.yourAmount}>
              <Input
                type="number" step="1" min="0" value={amount}
                onChange={(e) => { setAmount(e.target.value); setAmountConfirmed(false); }}
                required
              />
            </Field>
            <Checkbox checked={amountConfirmed} onChange={(e) => setAmountConfirmed(e.target.checked)}>
              {confirmLabel}
            </Checkbox>
            <Button disabled={!amountConfirmed} htmlType='submit' type='primary'>{t.pages.residentDonations.updateBtn}</Button>
            <Button onClick={() => setCancelOpen(true)} htmlType='button' danger>
              {t.pages.residentDonations.cancelRegistration}
            </Button>
          </Form>
        </Card>
      )}

      <Modal
        open={cancelOpen}
        title={t.pages.residentDonations.cancelRegistration}
        onOk={() => { setCancelOpen(false); void executeCancel(); }}
        onCancel={() => setCancelOpen(false)}
        okText={t.pages.residentDonations.confirmCancellation}
        okType="danger"
        cancelText={t.common.cancel}
        destroyOnHidden
      >
        <Typography.Text>{t.pages.residentDonations.cancelBody}</Typography.Text>
      </Modal>

      {status?.status === 'PAID' && (
        <Typography.Text type='secondary'>{t.pages.residentDonations.alreadyPaid}</Typography.Text>
      )}
    </div>
  );
}
