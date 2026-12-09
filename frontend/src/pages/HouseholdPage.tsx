import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { householdService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Household, HouseholdRequest } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

const EMPTY: HouseholdRequest = {
  householdCode: '', apartmentNumber: '', areaM2: 0, address: '', ownerName: '', phoneNumber: '',
};

export default function HouseholdPage() {
  const [items, setItems] = useState<Household[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [form, setForm] = useState<HouseholdRequest>(EMPTY);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [selected, setSelected] = useState<Household | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      if (appliedKeyword.trim()) {
        const results = await householdService.search(appliedKeyword.trim());
        setItems(results);
        setTotal(results.length);
      } else {
        const result = await householdService.list(page, 20);
        setItems(result.content);
        setTotal(result.totalElements);
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [page, appliedKeyword]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const payload: HouseholdRequest = {
        ...form,
        householdCode: form.householdCode?.trim() ? form.householdCode : undefined,
        areaM2: Number(form.areaM2),
      };
      if (editingId === null) {
        await householdService.create(payload);
      } else {
        await householdService.update(editingId, payload);
      }
      setForm(EMPTY);
      setEditingId(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onDelete(row: Household) {
    if (!window.confirm(`Delete household ${row.householdCode}?`)) return;
    try {
      await householdService.remove(row.id);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onSelect(row: Household) {
    setError(null);
    try {
      setSelected(await householdService.getById(row.id));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="page-title">Households</h1>
      {error && <div className="error-box">{error}</div>}

      <div className="panel">
        <h2>{editingId === null ? 'Create household' : 'Edit household'}</h2>
        <form className="form-grid" onSubmit={onSubmit}>
          <Field label="Household code (blank = auto)">
            <input value={form.householdCode ?? ''} onChange={(e) => setForm({ ...form, householdCode: e.target.value })} />
          </Field>
          <Field label="Apartment number">
            <input value={form.apartmentNumber} onChange={(e) => setForm({ ...form, apartmentNumber: e.target.value })} required />
          </Field>
          <Field label="Area (m²)">
            <input type="number" step="0.1" min="0" value={form.areaM2} onChange={(e) => setForm({ ...form, areaM2: Number(e.target.value) })} required />
          </Field>
          <Field label="Address">
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} required />
          </Field>
          <Field label="Owner name">
            <input value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} required />
          </Field>
          <Field label="Phone number">
            <input value={form.phoneNumber} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} required />
          </Field>
          <button className="btn" type="submit">{editingId === null ? 'Create' : 'Save changes'}</button>
          {editingId !== null && (
            <button className="btn secondary" type="button" onClick={() => { setEditingId(null); setForm(EMPTY); }}>Cancel</button>
          )}
        </form>
      </div>

      <div className="panel">
        <div className="toolbar">
          <input placeholder="Search keyword" value={keyword} onChange={(e) => setKeyword(e.target.value)} />
          <button className="btn" type="button" onClick={() => { setAppliedKeyword(keyword); setPage(0); }}>Search</button>
          {appliedKeyword && (
            <button className="btn secondary" type="button" onClick={() => { setKeyword(''); setAppliedKeyword(''); }}>Clear</button>
          )}
        </div>
        <ResourceTable
          columns={[
            { key: 'householdCode', label: 'Code' },
            { key: 'apartmentNumber', label: 'Apartment' },
            { key: 'areaM2', label: 'Area m²' },
            { key: 'ownerName', label: 'Owner' },
            { key: 'phoneNumber', label: 'Phone' },
            { key: 'residentCount', label: 'Residents' },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setForm({
              householdCode: row.householdCode, apartmentNumber: row.apartmentNumber, areaM2: row.areaM2,
              address: row.address, ownerName: row.ownerName, phoneNumber: row.phoneNumber,
            });
          }}
          onDelete={onDelete}
          extraActions={(row) => (
            <button type="button" className="btn small secondary" onClick={() => void onSelect(row)}>Details</button>
          )}
        />
        <div className="pager">
          <button className="btn small secondary" type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page + 1} · {total} total</span>
          <button className="btn small secondary" type="button" disabled={(page + 1) * 20 >= total} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </div>

      {selected && (
        <div className="panel">
          <h2>Detail — {selected.householdCode}</h2>
          <p>
            Members: {selected.members?.map((m) => m.fullName).join(', ') || 'none'} · Donations:{' '}
            {selected.donations?.length ?? 0} · Fee collections: {selected.feeCollections?.length ?? 0} · Population
            changes: {selected.populationChanges?.length ?? 0}
          </p>
        </div>
      )}
    </div>
  );
}
