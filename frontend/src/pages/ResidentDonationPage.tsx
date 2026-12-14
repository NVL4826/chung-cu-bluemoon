import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { residentDonationService } from '../services/residentDonation.service';
import { donationCampaignService } from '../services/donation.service';
import { errorMessage, isConflict } from '../services/api';
import type { DonationCampaign, DonationRegistrationView } from '../types/domain';
import Field from '../components/Field';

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
      <h1 className="page-title">My household donations</h1>
      {error && <div className="error-box">{error}</div>}
      {success && <div className="success-box">{success}</div>}

      <div className="panel">
        <div className="form-grid">
          <Field label="Donation campaign">
            <select
              value={campaignId}
              onChange={(e) => { setCampaignId(Number(e.target.value)); setStatus(null); }}
            >
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <button className="btn" type="button" onClick={() => void loadStatus()}>
            Load registration status
          </button>
        </div>
        {status && (
          <p className="empty">
            Campaign: {status.campaignName} · Household #{status.householdId} · Status: {status.status}
            {status.amount != null ? ` · Amount: ${Number(status.amount).toLocaleString('vi-VN')} VND` : ''}
          </p>
        )}
      </div>

      {status?.status === 'NOT_REGISTERED' && (
        <div className="panel">
          <h2>Register for this campaign</h2>
          <form className="form-grid" onSubmit={onRegister}>
            <Field label="Your donation amount">
              <input
                type="number" step="1" min="0" value={amount}
                onChange={(e) => { setAmount(e.target.value); setAmountConfirmed(false); }}
                required
              />
            </Field>
            <label className="field">
              <input
                type="checkbox" checked={amountConfirmed}
                onChange={(e) => setAmountConfirmed(e.target.checked)}
              />{' '}
              {confirmLabel}
            </label>
            <button className="btn" type="submit" disabled={!amountConfirmed}>Register donation</button>
          </form>
        </div>
      )}

      {registered && (
        <div className="panel">
          <h2>Update or cancel your registration</h2>
          <form className="form-grid" onSubmit={onUpdateAmount}>
            <Field label="Your donation amount">
              <input
                type="number" step="1" min="0" value={amount}
                onChange={(e) => { setAmount(e.target.value); setAmountConfirmed(false); }}
                required
              />
            </Field>
            <label className="field">
              <input
                type="checkbox" checked={amountConfirmed}
                onChange={(e) => setAmountConfirmed(e.target.checked)}
              />{' '}
              {confirmLabel}
            </label>
            <button className="btn" type="submit" disabled={!amountConfirmed}>Update amount</button>
            <button className="btn danger" type="button" onClick={() => void onCancel()}>
              Cancel registration
            </button>
          </form>
        </div>
      )}

      {status?.status === 'PAID' && (
        <p className="empty">Your household has already paid for this campaign.</p>
      )}
    </div>
  );
}
