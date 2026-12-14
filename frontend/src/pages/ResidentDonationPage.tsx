import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { residentDonationService } from '../services/residentDonation.service';
import { donationCampaignService } from '../services/donation.service';
import { errorMessage, isConflict } from '../services/api';
import type { DonationCampaign, DonationRegistrationView } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import { Alert, Button, Card, Input, Typography, Checkbox } from 'antd';

/**
 * UC043 kênh cư dân: hộ mình đăng ký/sửa/huỷ đóng góp tự nguyện theo đợt, giữ bước xác
 * nhận số tiền như trang BQT. Backend yêu cầu role RESIDENT trong khi tài khoản cư dân
 * hiện mang USER (chốt ở đợt FE-6) — trang nối đúng contract, chờ backend nới quyền.
 */
export default function ResidentDonationPage() {
  const [campaigns, setCampaigns] = useState<DonationCampaign[]>([]);
  const [campaignId, setCampaignId] = useState(0);
  const [status, setStatus] = useState<DonationRegistrationView | null>(null);
  const [amount, setAmount] = useState('');
  const [amountConfirmed, setAmountConfirmed] = useState(false);
  const [knownVersion, setKnownVersion] = useState<number | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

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

  async function onRegister(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      const saved = await residentDonationService.register(campaignId, Math.round(Number(amount)));
      setKnownVersion(saved.version);
      setSuccess('Donation registered.');
      await loadStatus();
    } catch (err) {
      setError(errorMessage(err));
      if (isConflict(err)) await loadStatus();
    }
  }

  async function onUpdateAmount(event: FormEvent) {
    event.preventDefault();
    if (!status?.donationId) return;
    setError(null);
    setSuccess(null);
    try {
      const saved = await residentDonationService.updateAmount(
        status.donationId, Math.round(Number(amount)), knownVersion,
      );
      setKnownVersion(saved.version);
      setSuccess('Donation amount updated.');
      await loadStatus();
    } catch (err) {
      setError(errorMessage(err));
      if (isConflict(err)) await loadStatus();
    }
  }

  async function onCancel() {
    if (!status?.donationId) return;
    setError(null);
    setSuccess(null);
    try {
      await residentDonationService.cancel(status.donationId);
      setSuccess('Donation registration cancelled.');
      setKnownVersion(undefined);
      await loadStatus();
    } catch (err) {
      setError(errorMessage(err));
      if (isConflict(err)) await loadStatus();
    }
  }

  const registered = status?.status === 'REGISTERED';
  const confirmLabel = `I confirm the amount of ${Number(amount || 0).toLocaleString('vi-VN')} VND`;

  return (
    <div>
      <Typography.Title
        level={1}
        style={{
          marginTop: 0,
          marginBottom: 16
        }}>My household donations</Typography.Title>
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        message={error}></Alert>}
      {success && <Alert
        type='success'
        showIcon
        style={{
          marginBottom: 14
        }}
        message={success}></Alert>}

      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Donation campaign">
            <AppSelect
              value={campaignId}
              onChange={(e) => { setCampaignId(Number(e.target.value)); setStatus(null); }}
            >
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </AppSelect>
          </Field>
          <Button onClick={() => void loadStatus()} htmlType='button' type='primary'>
            Load registration status
          </Button>
        </div>
        {status && (
          <Typography.Text type='secondary'>
            Campaign: {status.campaignName} · Household #{status.householdId} · Status: {status.status}
            {status.amount != null ? ` · Amount: ${Number(status.amount).toLocaleString('vi-VN')} VND` : ''}
          </Typography.Text>
        )}
      </Card>

      {status?.status === 'NOT_REGISTERED' && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>Register for this campaign</Typography.Title>
          <form onSubmit={onRegister} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label="Your donation amount">
              <Input
                type="number" step="1" min="0" value={amount}
                onChange={(e) => { setAmount(e.target.value); setAmountConfirmed(false); }}
                required
              />
            </Field>
            <Checkbox checked={amountConfirmed} onChange={(e) => setAmountConfirmed(e.target.checked)}>
              {confirmLabel}
            </Checkbox>
            <Button disabled={!amountConfirmed} htmlType='submit' type='primary'>Register donation</Button>
          </form>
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
            }}>Update or cancel your registration</Typography.Title>
          <form onSubmit={onUpdateAmount} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label="Your donation amount">
              <Input
                type="number" step="1" min="0" value={amount}
                onChange={(e) => { setAmount(e.target.value); setAmountConfirmed(false); }}
                required
              />
            </Field>
            <Checkbox checked={amountConfirmed} onChange={(e) => setAmountConfirmed(e.target.checked)}>
              {confirmLabel}
            </Checkbox>
            <Button disabled={!amountConfirmed} htmlType='submit' type='primary'>Update amount</Button>
            <Button onClick={() => void onCancel()} htmlType='button' danger>
              Cancel registration
            </Button>
          </form>
        </Card>
      )}

      {status?.status === 'PAID' && (
        <Typography.Text type='secondary'>Your household has already paid for this campaign.</Typography.Text>
      )}
    </div>
  );
}
