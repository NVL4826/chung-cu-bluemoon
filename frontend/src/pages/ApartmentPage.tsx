import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  apartmentService,
  type ApartmentListParams,
  type OwnershipRequest,
} from '../services/apartment.service';
import { errorMessage } from '../services/api';
import type { Apartment, ApartmentDetail, Ownership, OwnerType } from '../types/domain';
import { OWNER_TYPES } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

interface OwnerRowForm extends Omit<OwnershipRequest, 'version'> {}

const emptyOwnerRow: OwnerRowForm = {
  ownerType: 'INDIVIDUAL', name: '', phoneNumber: '', email: '', startDate: '',
};

type OwnerActionMode = 'add' | 'edit' | 'end' | 'replace';

interface OwnerActionState {
  mode: OwnerActionMode;
  ownershipId?: number;
  version?: number;
  ownerType: OwnerType;
  name: string;
  phoneNumber: string;
  email: string;
  startDate: string;
  endDate: string;
  reason: string;
}

export default function ApartmentPage() {
  const [items, setItems] = useState<Apartment[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [filters, setFilters] = useState({
    apartmentNumber: '', code: '', floor: '', type: '', areaFrom: '', areaTo: '', ownerName: '', occupied: '',
  });
  const [appliedFilters, setAppliedFilters] = useState<ApartmentListParams>({});

  const [form, setForm] = useState({ apartmentNumber: '', floor: '', type: '', areaM2: '', ownerStartDate: '' });
  const [ownerRows, setOwnerRows] = useState<OwnerRowForm[]>([emptyOwnerRow]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);

  const [detail, setDetail] = useState<ApartmentDetail | null>(null);
  const [ownerAction, setOwnerAction] = useState<OwnerActionState | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const result = await apartmentService.list(page, 20, appliedFilters);
      setItems(result.content);
      setTotal(result.totalElements);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [page, appliedFilters]);

  useEffect(() => {
    void reload();
  }, [reload]);

  function applyFilters() {
    setPage(0);
    setAppliedFilters({
      ...(filters.apartmentNumber.trim() ? { apartmentNumber: filters.apartmentNumber.trim() } : {}),
      ...(filters.code.trim() ? { code: filters.code.trim() } : {}),
      ...(filters.floor.trim() ? { floor: Number(filters.floor) } : {}),
      ...(filters.type.trim() ? { type: filters.type.trim() } : {}),
      ...(filters.areaFrom.trim() ? { areaFrom: Number(filters.areaFrom) } : {}),
      ...(filters.areaTo.trim() ? { areaTo: Number(filters.areaTo) } : {}),
      ...(filters.ownerName.trim() ? { ownerName: filters.ownerName.trim() } : {}),
      ...(filters.occupied !== '' ? { occupied: filters.occupied === 'true' } : {}),
    });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      if (editingId === null) {
        await apartmentService.create({
          apartmentNumber: form.apartmentNumber,
          floor: form.floor.trim() ? Number(form.floor) : undefined,
          type: form.type ? form.type : undefined,
          areaM2: Number(form.areaM2),
          ownerStartDate: form.ownerStartDate ? form.ownerStartDate : undefined,
          owners: ownerRows.map((row) => ({
            ownerType: row.ownerType,
            name: row.name,
            phoneNumber: row.phoneNumber ? row.phoneNumber : undefined,
            email: row.email ? row.email : undefined,
            startDate: row.startDate,
          })),
        });
        setSuccess('Apartment created.');
      } else {
        await apartmentService.update(editingId, {
          apartmentNumber: form.apartmentNumber,
          floor: form.floor.trim() ? Number(form.floor) : undefined,
          type: form.type ? form.type : undefined,
          areaM2: Number(form.areaM2),
          version: editingVersion,
        });
        setSuccess('Apartment updated.');
      }
      setEditingId(null);
      setEditingVersion(undefined);
      setForm({ apartmentNumber: '', floor: '', type: '', areaM2: '', ownerStartDate: '' });
      setOwnerRows([emptyOwnerRow]);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function startEdit(row: Apartment) {
    setEditingId(row.id);
    setEditingVersion(row.version);
    setForm({
      apartmentNumber: row.apartmentNumber,
      floor: row.floor != null ? String(row.floor) : '',
      type: row.type ?? '',
      areaM2: String(row.areaM2),
      ownerStartDate: '',
    });
  }

  async function viewDetail(id: number) {
    setError(null);
    try {
      setDetail(await apartmentService.getDetail(id, 0, 20));
      setOwnerAction(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function openOwnerAction(mode: OwnerActionMode, owner?: Ownership) {
    setOwnerAction({
      mode,
      ownershipId: owner?.id,
      version: owner?.version,
      ownerType: owner?.ownerType ?? 'INDIVIDUAL',
      name: owner?.name ?? '',
      phoneNumber: owner?.phoneNumber ?? '',
      email: owner?.email ?? '',
      startDate: owner?.startDate ?? '',
      endDate: '',
      reason: '',
    });
  }

  async function submitOwnerAction(event: FormEvent) {
    event.preventDefault();
    if (!detail || !ownerAction) return;
    setError(null);
    setSuccess(null);
    try {
      if (ownerAction.mode === 'add') {
        await apartmentService.addOwnership(detail.id, {
          ownerType: ownerAction.ownerType,
          name: ownerAction.name,
          phoneNumber: ownerAction.phoneNumber ? ownerAction.phoneNumber : undefined,
          email: ownerAction.email ? ownerAction.email : undefined,
          startDate: ownerAction.startDate,
        });
        setSuccess('Ownership added.');
      } else if (ownerAction.mode === 'edit' && ownerAction.ownershipId) {
        await apartmentService.updateOwnership(detail.id, ownerAction.ownershipId, {
          ownerType: ownerAction.ownerType,
          name: ownerAction.name,
          phoneNumber: ownerAction.phoneNumber ? ownerAction.phoneNumber : undefined,
          email: ownerAction.email ? ownerAction.email : undefined,
          startDate: ownerAction.startDate,
          version: ownerAction.version,
        });
        setSuccess('Ownership updated.');
      } else if (ownerAction.mode === 'end' && ownerAction.ownershipId) {
        await apartmentService.endOwnership(detail.id, ownerAction.ownershipId, {
          endDate: ownerAction.endDate ? ownerAction.endDate : undefined,
          reason: ownerAction.reason,
          version: ownerAction.version,
        });
        setSuccess('Ownership ended.');
      } else if (ownerAction.mode === 'replace' && ownerAction.ownershipId) {
        await apartmentService.replaceOwnership(detail.id, ownerAction.ownershipId, {
          ownerType: ownerAction.ownerType,
          name: ownerAction.name,
          phoneNumber: ownerAction.phoneNumber ? ownerAction.phoneNumber : undefined,
          email: ownerAction.email ? ownerAction.email : undefined,
          startDate: ownerAction.startDate,
          reason: ownerAction.reason,
          version: ownerAction.version,
        });
        setSuccess('Ownership replaced.');
      }
      setOwnerAction(null);
      await Promise.all([viewDetail(detail.id), reload()]);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="page-title">Apartments</h1>
      {error && <div className="error-box">{error}</div>}
      {success && <div className="success-box">{success}</div>}

      <div className="panel">
        <h2>{editingId === null ? 'Create apartment' : 'Edit apartment'}</h2>
        <form onSubmit={onSubmit}>
          <div className="form-grid">
            <Field label="Apartment number">
              <input value={form.apartmentNumber} onChange={(e) => setForm({ ...form, apartmentNumber: e.target.value })} required />
            </Field>
            <Field label="Floor">
              <input type="number" min="1" value={form.floor} onChange={(e) => setForm({ ...form, floor: e.target.value })} />
            </Field>
            <Field label="Type">
              <input value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} />
            </Field>
            <Field label="Area (m²)">
              <input type="number" step="0.1" min="0" value={form.areaM2} onChange={(e) => setForm({ ...form, areaM2: e.target.value })} required />
            </Field>
            {editingId === null && (
              <Field label="Owners effective date">
                <input type="date" value={form.ownerStartDate} onChange={(e) => setForm({ ...form, ownerStartDate: e.target.value })} />
              </Field>
            )}
          </div>
          {editingId === null && (
            <>
              <h3>Initial owners</h3>
              {ownerRows.map((row, index) => (
                <div key={index} className="form-grid">
                  <Field label="Owner type">
                    <select
                      value={row.ownerType}
                      onChange={(e) => setOwnerRows((rows) => rows.map((r, i) => (i === index ? { ...r, ownerType: e.target.value as OwnerType } : r)))}
                    >
                      {OWNER_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </Field>
                  <Field label="Owner name">
                    <input value={row.name} onChange={(e) => setOwnerRows((rows) => rows.map((r, i) => (i === index ? { ...r, name: e.target.value } : r)))} required />
                  </Field>
                  <Field label="Owner phone">
                    <input value={row.phoneNumber ?? ''} onChange={(e) => setOwnerRows((rows) => rows.map((r, i) => (i === index ? { ...r, phoneNumber: e.target.value } : r)))} />
                  </Field>
                  <Field label="Owner email">
                    <input value={row.email ?? ''} onChange={(e) => setOwnerRows((rows) => rows.map((r, i) => (i === index ? { ...r, email: e.target.value } : r)))} />
                  </Field>
                  <Field label="Start date">
                    <input type="date" value={row.startDate} onChange={(e) => setOwnerRows((rows) => rows.map((r, i) => (i === index ? { ...r, startDate: e.target.value } : r)))} required />
                  </Field>
                  <button
                    type="button" className="btn small danger"
                    onClick={() => setOwnerRows((rows) => rows.filter((_, i) => i !== index))}
                  >
                    Remove owner
                  </button>
                </div>
              ))}
              <button
                type="button" className="btn small secondary"
                onClick={() => setOwnerRows((rows) => [...rows, emptyOwnerRow])}
              >
                Add owner
              </button>
            </>
          )}
          <div className="toolbar">
            <button className="btn" type="submit">{editingId === null ? 'Create apartment' : 'Save changes'}</button>
            {editingId !== null && (
              <button
                className="btn secondary" type="button"
                onClick={() => {
                  setEditingId(null);
                  setEditingVersion(undefined);
                  setForm({ apartmentNumber: '', floor: '', type: '', areaM2: '', ownerStartDate: '' });
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="panel">
        <div className="toolbar">
          <input placeholder="Apartment number" value={filters.apartmentNumber} onChange={(e) => setFilters({ ...filters, apartmentNumber: e.target.value })} />
          <input placeholder="Code" value={filters.code} onChange={(e) => setFilters({ ...filters, code: e.target.value })} />
          <input placeholder="Floor" type="number" min="1" value={filters.floor} onChange={(e) => setFilters({ ...filters, floor: e.target.value })} />
          <input placeholder="Type" value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })} />
          <input placeholder="Area from" type="number" min="0" value={filters.areaFrom} onChange={(e) => setFilters({ ...filters, areaFrom: e.target.value })} />
          <input placeholder="Area to" type="number" min="0" value={filters.areaTo} onChange={(e) => setFilters({ ...filters, areaTo: e.target.value })} />
          <input placeholder="Owner name" value={filters.ownerName} onChange={(e) => setFilters({ ...filters, ownerName: e.target.value })} />
          <select aria-label="Occupied" value={filters.occupied} onChange={(e) => setFilters({ ...filters, occupied: e.target.value })}>
            <option value="">All occupancy</option>
            <option value="true">Occupied</option>
            <option value="false">Empty</option>
          </select>
          <button className="btn" type="button" onClick={applyFilters}>Search</button>
        </div>
        <ResourceTable
          columns={[
            { key: 'apartmentNumber', label: 'Apartment' },
            { key: 'code', label: 'Code' },
            { key: 'floor', label: 'Floor', render: (r) => r.floor ?? '' },
            { key: 'type', label: 'Type', render: (r) => r.type ?? '' },
            { key: 'areaM2', label: 'Area m²' },
            { key: 'occupied', label: 'Occupied', render: (r) => (r.occupied ? 'Yes' : 'No') },
            {
              key: 'activeOwners', label: 'Active owners',
              render: (r) => (r.activeOwners ?? []).map((o) => o.name).join(', '),
            },
          ]}
          rows={items}
          onEdit={startEdit}
          extraActions={(row) => (
            <button type="button" className="btn small secondary" onClick={() => void viewDetail(row.id)}>View</button>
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
          <h2>Detail — {detail.apartmentNumber}</h2>
          <p>
            Code: {detail.code ?? '—'} · Floor: {detail.floor ?? '—'} · Type: {detail.type ?? '—'} · Area:{' '}
            {detail.areaM2} m² · Occupied: {detail.occupied ? 'Yes' : 'No'}
          </p>
          {detail.occupied ? (
            <p>
              Current household: {detail.currentHeadName ?? '—'} · Phone: {detail.currentHouseholdPhoneNumber ?? '—'} ·
              Email: {detail.currentHouseholdContactEmail ?? '—'}
            </p>
          ) : (
            <p className="empty">No household is living in this apartment.</p>
          )}

          <h3>Active owners</h3>
          <ResourceTable
            columns={[
              { key: 'name', label: 'Name' },
              { key: 'ownerType', label: 'Type' },
              { key: 'phoneNumber', label: 'Phone', render: (r) => r.phoneNumber ?? '' },
              { key: 'email', label: 'Email', render: (r) => r.email ?? '' },
              { key: 'startDate', label: 'Start' },
            ]}
            rows={detail.activeOwners}
            extraActions={(row) => (
              <>
                <button type="button" className="btn small" onClick={() => openOwnerAction('edit', row)}>Edit ownership</button>
                <button type="button" className="btn small danger" onClick={() => openOwnerAction('end', row)}>End ownership</button>
                <button type="button" className="btn small secondary" onClick={() => openOwnerAction('replace', row)}>Replace ownership</button>
              </>
            )}
          />
          <button type="button" className="btn small" onClick={() => openOwnerAction('add')}>Add ownership</button>

          <h3>Ownership history</h3>
          <ResourceTable
            columns={[
              { key: 'name', label: 'Name' },
              { key: 'ownerType', label: 'Type' },
              { key: 'startDate', label: 'Start' },
              { key: 'endDate', label: 'End', render: (r) => r.endDate ?? '' },
              { key: 'effectiveEndDate', label: 'Effective end', render: (r) => r.effectiveEndDate ?? '' },
              { key: 'endReason', label: 'End reason', render: (r) => r.endReason ?? '' },
            ]}
            rows={detail.ownershipHistory.content}
          />

          {ownerAction && (
            <form onSubmit={submitOwnerAction}>
              <h3>
                {ownerAction.mode === 'add' && 'Add ownership'}
                {ownerAction.mode === 'edit' && 'Edit ownership'}
                {ownerAction.mode === 'end' && 'End ownership'}
                {ownerAction.mode === 'replace' && 'Replace ownership'}
              </h3>
              {ownerAction.mode !== 'end' && (
                <div className="form-grid">
                  <Field label={ownerAction.mode === 'replace' ? 'New owner name' : 'Owner name'}>
                    <input
                      value={ownerAction.name}
                      onChange={(e) => setOwnerAction({ ...ownerAction, name: e.target.value })} required
                    />
                  </Field>
                  <Field label="Owner type">
                    <select value={ownerAction.ownerType} onChange={(e) => setOwnerAction({ ...ownerAction, ownerType: e.target.value as OwnerType })}>
                      {OWNER_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </Field>
                  <Field label="Owner phone">
                    <input value={ownerAction.phoneNumber} onChange={(e) => setOwnerAction({ ...ownerAction, phoneNumber: e.target.value })} />
                  </Field>
                  <Field label="Owner email">
                    <input value={ownerAction.email} onChange={(e) => setOwnerAction({ ...ownerAction, email: e.target.value })} />
                  </Field>
                  <Field label="Start date">
                    <input type="date" value={ownerAction.startDate} onChange={(e) => setOwnerAction({ ...ownerAction, startDate: e.target.value })} required />
                  </Field>
                </div>
              )}
              {ownerAction.mode === 'end' && (
                <div className="form-grid">
                  <Field label="Ownership end date">
                    <input type="date" value={ownerAction.endDate} onChange={(e) => setOwnerAction({ ...ownerAction, endDate: e.target.value })} />
                  </Field>
                </div>
              )}
              {(ownerAction.mode === 'end' || ownerAction.mode === 'replace') && (
                <div className="form-grid">
                  <Field label="End reason">
                    <input
                      maxLength={500} value={ownerAction.reason}
                      onChange={(e) => setOwnerAction({ ...ownerAction, reason: e.target.value })} required
                    />
                  </Field>
                </div>
              )}
              <div className="toolbar">
                <button className="btn" type="submit">
                  {ownerAction.mode === 'add' && 'Create ownership'}
                  {ownerAction.mode === 'edit' && 'Save ownership'}
                  {ownerAction.mode === 'end' && 'Confirm end ownership'}
                  {ownerAction.mode === 'replace' && 'Confirm replace ownership'}
                </button>
                <button className="btn secondary" type="button" onClick={() => setOwnerAction(null)}>Cancel</button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
