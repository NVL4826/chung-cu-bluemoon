import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { householdService, residentService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Household, Resident, ResidentRequest } from '../types/domain';
import { GENDERS, RELATIONSHIPS } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

export default function ResidentPage() {
  const [items, setItems] = useState<Resident[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [keyword, setKeyword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ResidentRequest>({
    householdId: 0, fullName: '', dateOfBirth: '', gender: 'MALE', idCardNumber: '',
    relationshipWithOwner: 'CHILD', isOwner: false,
  });

  const reload = useCallback(async () => {
    setError(null);
    try {
      const result = await residentService.list(page, 20);
      setItems(result.content);
      setTotal(result.totalElements);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [page]);

  useEffect(() => {
    void reload();
    householdService.list(0, 200).then((p) => {
      setHouseholds(p.content);
      if (p.content[0]) {
        setForm((current) => (current.householdId === 0 ? { ...current, householdId: p.content[0].id } : current));
      }
    }).catch(() => undefined);
  }, [reload]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      if (editingId === null) {
        await residentService.create(form);
      } else {
        await residentService.update(editingId, form);
      }
      setEditingId(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onSearch() {
    setError(null);
    try {
      setItems(keyword.trim() ? await residentService.search(keyword.trim()) : (await residentService.list(page, 20)).content);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="page-title">Residents</h1>
      {error && <div className="error-box">{error}</div>}
      <div className="panel">
        <h2>{editingId === null ? 'Add resident' : 'Edit resident'}</h2>
        <form className="form-grid" onSubmit={onSubmit}>
          <Field label="Household">
            <select value={form.householdId} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </select>
          </Field>
          <Field label="Full name">
            <input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
          </Field>
          <Field label="Date of birth">
            <input type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} required />
          </Field>
          <Field label="Gender">
            <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as ResidentRequest['gender'] })}>
              {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="ID card number">
            <input value={form.idCardNumber} onChange={(e) => setForm({ ...form, idCardNumber: e.target.value })} />
          </Field>
          <Field label="Relationship with owner">
            <select value={form.relationshipWithOwner} onChange={(e) => setForm({ ...form, relationshipWithOwner: e.target.value as ResidentRequest['relationshipWithOwner'] })}>
              {RELATIONSHIPS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
          <label className="checkbox-row">
            <input type="checkbox" checked={form.isOwner} onChange={(e) => setForm({ ...form, isOwner: e.target.checked })} />
            Household owner
          </label>
          <button className="btn" type="submit">{editingId === null ? 'Create' : 'Save changes'}</button>
        </form>
      </div>
      <div className="panel">
        <div className="toolbar">
          <input placeholder="Search by name or ID card" value={keyword} onChange={(e) => setKeyword(e.target.value)} />
          <button className="btn" type="button" onClick={() => void onSearch()}>Search</button>
        </div>
        <ResourceTable
          columns={[
            { key: 'fullName', label: 'Name' },
            { key: 'householdCode', label: 'Household' },
            { key: 'dateOfBirth', label: 'Date of birth' },
            { key: 'gender', label: 'Gender' },
            { key: 'idCardNumber', label: 'ID card' },
            { key: 'relationshipWithOwner', label: 'Relationship' },
            { key: 'isOwner', label: 'Owner', render: (r) => (r.isOwner ? 'Yes' : 'No') },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setForm({
              householdId: row.householdId, fullName: row.fullName, dateOfBirth: row.dateOfBirth,
              gender: row.gender, idCardNumber: row.idCardNumber ?? '',
              relationshipWithOwner: row.relationshipWithOwner, isOwner: row.isOwner,
            });
          }}
          onDelete={async (row) => {
            if (!window.confirm(`Delete resident ${row.fullName}?`)) return;
            try {
              await residentService.remove(row.id);
              await reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
        />
        <div className="pager">
          <button className="btn small secondary" type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page + 1} · {total} total</span>
          <button className="btn small secondary" type="button" disabled={(page + 1) * 20 >= total} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </div>
    </div>
  );
}
