import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { donationCampaignService, donationTypeService, type DonationCampaignRequest } from '../services/donation.service';
import { errorMessage } from '../services/api';
import type { DonationCampaign, DonationType } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

export default function DonationCampaignPage() {
  const [items, setItems] = useState<DonationCampaign[]>([]);
  const [donationTypes, setDonationTypes] = useState<DonationType[]>([]);
  const [onlyActive, setOnlyActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<DonationCampaignRequest>({
    name: '', description: '', startDate: '', endDate: '', targetAmount: 0, donationTypeId: 0,
  });

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [campaigns, types] = await Promise.all([
        onlyActive ? donationCampaignService.listActive() : donationCampaignService.listAll(),
        donationTypeService.listActive(),
      ]);
      setItems(campaigns);
      setDonationTypes(types);
      setForm((current) => (current.donationTypeId === 0 && types[0]
        ? { ...current, donationTypeId: types[0].id }
        : current));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [onlyActive]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const payload: DonationCampaignRequest = {
        ...form,
        donationTypeId: Number(form.donationTypeId),
        endDate: form.endDate ? form.endDate : undefined,
        targetAmount: form.targetAmount ? Number(form.targetAmount) : undefined,
      };
      if (editingId === null) {
        await donationCampaignService.create(payload);
      } else {
        await donationCampaignService.update(editingId, payload);
      }
      setEditingId(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="page-title">Donation Campaigns</h1>
      {error && <div className="error-box">{error}</div>}
      <div className="panel">
        <h2>{editingId === null ? 'Create campaign' : 'Edit campaign'}</h2>
        <form className="form-grid" onSubmit={onSubmit}>
          <Field label="Name">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field label="Description">
            <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
          </Field>
          <Field label="Start date">
            <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
          </Field>
          <Field label="End date">
            <input type="date" value={form.endDate ?? ''} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </Field>
          <Field label="Target amount">
            <input type="number" step="0.01" min="0" value={form.targetAmount} onChange={(e) => setForm({ ...form, targetAmount: Number(e.target.value) })} />
          </Field>
          <Field label="Donation type">
            <select value={form.donationTypeId} onChange={(e) => setForm({ ...form, donationTypeId: Number(e.target.value) })} required>
              {donationTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <button className="btn" type="submit">{editingId === null ? 'Create' : 'Save changes'}</button>
        </form>
      </div>
      <div className="panel">
        <div className="toolbar">
          <label className="checkbox-row">
            <input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} />
            Active only
          </label>
        </div>
        <ResourceTable
          columns={[
            { key: 'name', label: 'Name' },
            { key: 'startDate', label: 'Start' },
            { key: 'endDate', label: 'End' },
            { key: 'targetAmount', label: 'Target' },
            { key: 'totalDonated', label: 'Donated' },
            { key: 'remainingAmount', label: 'Remaining' },
            { key: 'totalDonors', label: 'Donations' },
            { key: 'isActive', label: 'Active', render: (r) => (r.isActive ? 'Yes' : 'No') },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setForm({
              name: row.name, description: row.description, startDate: row.startDate,
              endDate: row.endDate ?? '', targetAmount: row.targetAmount ?? 0,
              donationTypeId: row.donationTypeId ?? donationTypes[0]?.id ?? 0,
            });
          }}
          onDelete={async (row) => {
            try {
              await donationCampaignService.remove(row.id);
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
