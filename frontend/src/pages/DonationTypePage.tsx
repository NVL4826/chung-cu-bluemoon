import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { donationTypeService, type DonationTypeDetail } from '../services/donation.service';
import { errorMessage } from '../services/api';
import type { DonationType } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

export default function DonationTypePage() {
  const [items, setItems] = useState<DonationType[]>([]);
  const [keyword, setKeyword] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const [detail, setDetail] = useState<DonationTypeDetail | null>(null);
  const [form, setForm] = useState({ name: '', description: '' });

  const reload = useCallback(async () => {
    setError(null);
    try {
      setItems(await donationTypeService.list({
        ...(keyword.trim() ? { keyword: keyword.trim() } : {}),
        ...(activeOnly ? { active: true } : {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [keyword, activeOnly]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      const payload = {
        name: form.name,
        description: form.description ? form.description : undefined,
        version: editingId !== null ? editingVersion : undefined,
      };
      if (editingId === null) {
        await donationTypeService.create(payload);
        setSuccess('Donation type created.');
      } else {
        await donationTypeService.update(editingId, payload);
        setSuccess('Donation type updated.');
      }
      setEditingId(null);
      setEditingVersion(undefined);
      setForm({ name: '', description: '' });
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onStopApplying(id: number) {
    setError(null);
    setSuccess(null);
    try {
      await donationTypeService.stopApplying(id);
      setSuccess('Donation type stopped applying.');
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onDetail(id: number) {
    setError(null);
    try {
      setDetail(await donationTypeService.getDetail(id));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="page-title">Donation Types</h1>
      {error && <div className="error-box">{error}</div>}
      {success && <div className="success-box">{success}</div>}

      <div className="panel">
        <h2>{editingId === null ? 'Create donation type' : 'Edit donation type'}</h2>
        <form className="form-grid" onSubmit={onSubmit}>
          <Field label="Name">
            <input value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field label="Description">
            <input value={form.description} maxLength={500} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <button className="btn" type="submit">{editingId === null ? 'Create' : 'Save changes'}</button>
          {editingId !== null && (
            <button
              className="btn secondary" type="button"
              onClick={() => { setEditingId(null); setEditingVersion(undefined); setForm({ name: '', description: '' }); }}
            >
              Cancel
            </button>
          )}
        </form>
      </div>

      <div className="panel">
        <div className="toolbar">
          <input placeholder="Search keyword" value={keyword} onChange={(e) => setKeyword(e.target.value)} />
          <label className="checkbox-row">
            <input type="checkbox" checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)} />
            Active only
          </label>
        </div>
        <ResourceTable
          columns={[
            { key: 'name', label: 'Name' },
            { key: 'description', label: 'Description', render: (r) => r.description ?? '' },
            { key: 'active', label: 'Applying', render: (r) => (r.active ? 'Yes' : 'No') },
            { key: 'updatedAt', label: 'Updated', render: (r) => r.updatedAt ?? '' },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setEditingVersion(row.version);
            setForm({ name: row.name, description: row.description ?? '' });
          }}
          extraActions={(row) => (
            <>
              <button type="button" className="btn small secondary" onClick={() => void onDetail(row.id)}>Details</button>
              {row.active ? (
                <button type="button" className="btn small danger" onClick={() => void onStopApplying(row.id)}>Stop applying</button>
              ) : null}
            </>
          )}
        />
      </div>

      {detail && (
        <div className="panel">
          <h2>Detail — {detail.donationType.name}</h2>
          <p>
            {detail.donationType.description ?? '—'} · Applying:{' '}
            {detail.donationType.active ? 'Yes' : 'No'}
          </p>
          <ResourceTable
            columns={[
              { key: 'name', label: 'Campaign' },
              { key: 'startDate', label: 'Start' },
              { key: 'endDate', label: 'End', render: (r) => r.endDate ?? '' },
              { key: 'status', label: 'Status', render: (r) => r.status ?? '' },
            ]}
            rows={detail.campaigns}
          />
        </div>
      )}
    </div>
  );
}
