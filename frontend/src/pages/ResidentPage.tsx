import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { householdService, residentService, type ResidentListParams } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Household, Resident, ResidentDetail, ResidentRequest } from '../types/domain';
import { GENDERS, RELATIONSHIPS } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

export default function ResidentPage() {
  const [items, setItems] = useState<Resident[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const [detail, setDetail] = useState<ResidentDetail | null>(null);
  const [form, setForm] = useState<ResidentRequest>({
    householdId: 0, fullName: '', dateOfBirth: '', gender: 'MALE', idCardNumber: '',
    relationshipWithOwner: 'CHILD', isOwner: false, phoneNumber: '', email: '',
  });

  const [filters, setFilters] = useState({
    apartmentNumber: '', name: '', phone: '', scope: 'RESIDING', residencyStatus: '',
  });
  const [appliedFilters, setAppliedFilters] = useState<ResidentListParams>({ scope: 'RESIDING' });

  const reload = useCallback(async () => {
    setError(null);
    try {
      const result = await residentService.list(page, 20, appliedFilters);
      setItems(result.content);
      setTotal(result.totalElements);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [page, appliedFilters]);

  useEffect(() => {
    void reload();
    householdService.listAll().then((items) => {
      setHouseholds(items);
      if (items[0]) {
        setForm((current) => (current.householdId === 0 ? { ...current, householdId: items[0].id } : current));
      }
    }).catch(() => undefined);
  }, [reload]);

  function applyFilters() {
    setPage(0);
    setAppliedFilters({
      ...(filters.apartmentNumber.trim() ? { apartmentNumber: filters.apartmentNumber.trim() } : {}),
      ...(filters.name.trim() ? { name: filters.name.trim() } : {}),
      ...(filters.phone.trim() ? { phone: filters.phone.trim() } : {}),
      scope: filters.scope as ResidentListParams['scope'],
      ...(filters.residencyStatus ? { residencyStatus: filters.residencyStatus } : {}),
    });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const payload: ResidentRequest = {
        ...form,
        householdId: Number(form.householdId),
        idCardNumber: form.idCardNumber ? form.idCardNumber : undefined,
        phoneNumber: form.phoneNumber ? form.phoneNumber : undefined,
        email: form.email ? form.email : undefined,
        version: editingId !== null ? editingVersion : undefined,
      };
      if (editingId === null) {
        await residentService.create(payload);
      } else {
        await residentService.update(editingId, payload);
      }
      setEditingId(null);
      setEditingVersion(undefined);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onDetail(row: Resident) {
    setError(null);
    try {
      setDetail(await residentService.getDetail(row.id, 0, 20));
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
          <Field label="Phone number">
            <input value={form.phoneNumber ?? ''} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} />
          </Field>
          <Field label="Email">
            <input value={form.email ?? ''} onChange={(e) => setForm({ ...form, email: e.target.value })} />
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
          <input placeholder="Apartment number" value={filters.apartmentNumber} onChange={(e) => setFilters({ ...filters, apartmentNumber: e.target.value })} />
          <input placeholder="Full name" value={filters.name} onChange={(e) => setFilters({ ...filters, name: e.target.value })} />
          <input placeholder="Phone (digits, min 3)" value={filters.phone} onChange={(e) => setFilters({ ...filters, phone: e.target.value })} />
          <select aria-label="Residency scope" value={filters.scope} onChange={(e) => setFilters({ ...filters, scope: e.target.value })}>
            <option value="RESIDING">Residing</option>
            <option value="ENDED">Ended</option>
            <option value="ALL">All</option>
          </select>
          <select aria-label="Residency status" value={filters.residencyStatus} onChange={(e) => setFilters({ ...filters, residencyStatus: e.target.value })}>
            <option value="">All residency statuses</option>
            <option value="PERMANENT">Permanent</option>
            <option value="TEMPORARY_RESIDENCE">Temporary residence</option>
            <option value="TEMPORARY_ABSENCE">Temporary absence</option>
            <option value="ENDED">Ended</option>
          </select>
          <button className="btn" type="button" onClick={applyFilters}>Search</button>
        </div>
        <ResourceTable
          columns={[
            { key: 'fullName', label: 'Name' },
            { key: 'apartmentNumber', label: 'Apartment', render: (r) => r.apartmentNumber ?? '' },
            { key: 'householdCode', label: 'Household' },
            { key: 'dateOfBirth', label: 'Date of birth' },
            { key: 'gender', label: 'Gender' },
            { key: 'phoneNumber', label: 'Phone', render: (r) => r.phoneNumber ?? '' },
            { key: 'idCardNumber', label: 'ID card' },
            { key: 'relationshipWithOwner', label: 'Relationship' },
            { key: 'householdRole', label: 'Household role', render: (r) => r.householdRole ?? '' },
            { key: 'residencyStatus', label: 'Residency status', render: (r) => r.residencyStatus ?? '' },
            { key: 'expectedEndDate', label: 'Expected end', render: (r) => r.expectedEndDate ?? '' },
            { key: 'isOwner', label: 'Owner', render: (r) => (r.isOwner ? 'Yes' : 'No') },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setEditingVersion(row.version);
            setForm({
              householdId: row.householdId, fullName: row.fullName, dateOfBirth: row.dateOfBirth,
              gender: row.gender, idCardNumber: row.idCardNumber ?? '',
              phoneNumber: row.phoneNumber ?? '', email: row.email ?? '',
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
          extraActions={(row) => (
            <button type="button" className="btn small secondary" onClick={() => void onDetail(row)}>Details</button>
          )}
        />
        <div className="pager">
          <button className="btn small secondary" type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page + 1} · {total} total</span>
          <button className="btn small secondary" type="button" disabled={(page + 1) * 20 >= total} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </div>

      {detail && (
        <div className="panel">
          <h2>Detail — {detail.resident.fullName}</h2>
          <p>
            Household: {detail.householdCode ?? '—'} ({detail.apartmentNumber ?? '—'}) · Household status:{' '}
            {detail.householdStatus ?? '—'} · {detail.householdIsCurrent ? 'Current household' : 'Last household'} ·
            Head: {detail.headName ?? '—'} · Role: {detail.householdRole ?? '—'} · Residency status:{' '}
            {detail.resident.residencyStatus ?? '—'}
            {detail.resident.expectedEndDate ? ` · Expected end: ${detail.resident.expectedEndDate}` : ''}
          </p>
          <h3>Population history</h3>
          <ResourceTable
            columns={[
              { key: 'changeType', label: 'Type' },
              { key: 'startDate', label: 'Start' },
              { key: 'endDate', label: 'End', render: (r) => r.endDate ?? r.expectedEndDate ?? '' },
              { key: 'reason', label: 'Reason', render: (r) => r.reason ?? '' },
            ]}
            rows={detail.history.content}
          />
        </div>
      )}
    </div>
  );
}
