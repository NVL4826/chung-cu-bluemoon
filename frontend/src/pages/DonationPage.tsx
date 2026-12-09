import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { donationCampaignService, donationService, type DonationRequest } from '../services/donation.service';
import { householdService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Donation, DonationCampaign, Household } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

export default function DonationPage() {
  const [items, setItems] = useState<Donation[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [campaigns, setCampaigns] = useState<DonationCampaign[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<DonationRequest>({
    householdId: 0, donationCampaignId: 0, amount: 0, donationDate: '',
  });

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [page, householdPage, campaignList] = await Promise.all([
        donationService.list(0, 100),
        householdService.list(0, 200),
        donationCampaignService.listAll(),
      ]);
      setItems(page.content);
      setHouseholds(householdPage.content);
      setCampaigns(campaignList);
      setForm((current) => ({
        ...current,
        householdId: current.householdId || householdPage.content[0]?.id || 0,
        donationCampaignId: current.donationCampaignId || campaignList[0]?.id || 0,
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const payload: DonationRequest = {
        householdId: Number(form.householdId),
        donationCampaignId: Number(form.donationCampaignId),
        amount: Number(form.amount),
        donationDate: form.donationDate ? form.donationDate : undefined,
      };
      if (editingId === null) {
        await donationService.create(payload);
      } else {
        await donationService.update(editingId, payload);
      }
      setEditingId(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="page-title">Donations</h1>
      {error && <div className="error-box">{error}</div>}
      <div className="panel">
        <h2>{editingId === null ? 'Record donation' : 'Edit donation'}</h2>
        <form className="form-grid" onSubmit={onSubmit}>
          <Field label="Household">
            <select value={form.householdId} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </select>
          </Field>
          <Field label="Campaign">
            <select value={form.donationCampaignId} onChange={(e) => setForm({ ...form, donationCampaignId: Number(e.target.value) })} required>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Amount">
            <input type="number" step="0.01" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} required />
          </Field>
          <Field label="Date">
            <input type="date" value={form.donationDate ?? ''} onChange={(e) => setForm({ ...form, donationDate: e.target.value })} />
          </Field>
          <button className="btn" type="submit">{editingId === null ? 'Create' : 'Save changes'}</button>
        </form>
      </div>
      <div className="panel">
        <ResourceTable
          columns={[
            { key: 'householdCode', label: 'Household' },
            { key: 'campaignName', label: 'Campaign' },
            { key: 'amount', label: 'Amount' },
            { key: 'donationDate', label: 'Date' },
            { key: 'createdBy', label: 'Recorded by' },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setForm({
              householdId: row.householdId, donationCampaignId: row.donationCampaignId,
              amount: row.amount, donationDate: row.donationDate ?? '',
            });
          }}
          onDelete={async (row) => {
            try {
              await donationService.remove(row.id);
              await reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
        />
      </div>
    </div>
  );
}
