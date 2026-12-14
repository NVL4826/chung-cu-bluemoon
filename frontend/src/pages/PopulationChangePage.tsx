import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { populationChangeService, type PopulationChangeRequest } from '../services/populationChange.service';
import { householdService, residentService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Household, PopulationChange, Resident } from '../types/domain';
import { CHANGE_TYPES } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

const HEAD_DEPARTURE_TYPES = ['MOVE_OUT', 'DEATH'];

export default function PopulationChangePage() {
  const [items, setItems] = useState<PopulationChange[]>([]);
  const [residents, setResidents] = useState<Resident[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [filterResidentId, setFilterResidentId] = useState(0);
  const [filterHouseholdId, setFilterHouseholdId] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<PopulationChange | null>(null);
  const [extendTarget, setExtendTarget] = useState<PopulationChange | null>(null);
  const [extendEndDate, setExtendEndDate] = useState('');
  const [form, setForm] = useState<PopulationChangeRequest>({
    residentId: 0, changeType: 'MOVE_IN', startDate: '', endDate: '', reason: '',
    destinationAddress: '', sourceAddress: '',
  });
  const [headSuccessor, setHeadSuccessor] = useState({ newHeadResidentId: 0, endHousehold: false });

  const selectedResident = residents.find((r) => r.id === form.residentId);
  const needsHeadDecision = Boolean(
    selectedResident?.isOwner && HEAD_DEPARTURE_TYPES.includes(form.changeType),
  );
  const headCandidates = residents.filter(
    (r) => r.householdId === selectedResident?.householdId
      && r.id !== selectedResident?.id
      && r.residencyStatus !== 'ENDED',
  );

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [changes, residents, households] = await Promise.all([
        populationChangeService.list(0, 100).then((p) => p.content),
        residentService.listAll(),
        householdService.listAll(),
      ]);
      setItems(changes);
      setResidents(residents);
      setHouseholds(households);
      setForm((current) => (current.residentId === 0 && residents[0]
        ? { ...current, residentId: residents[0].id }
        : current));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function applyResidentFilter(id: number) {
    setFilterResidentId(id);
    setFilterHouseholdId(0);
    setError(null);
    try {
      setItems(id ? await populationChangeService.listByResident(id) : (await populationChangeService.list(0, 100)).content);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function applyHouseholdFilter(id: number) {
    setFilterHouseholdId(id);
    setFilterResidentId(0);
    setError(null);
    try {
      setItems(id ? await populationChangeService.listByHousehold(id) : (await populationChangeService.list(0, 100)).content);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (needsHeadDecision && !headSuccessor.newHeadResidentId && !headSuccessor.endHousehold) {
      setError('Choose a new head or end the household');
      return;
    }
    try {
      await populationChangeService.create({
        ...form,
        residentId: Number(form.residentId),
        endDate: form.endDate ? form.endDate : undefined,
        reason: form.reason ? form.reason : undefined,
        destinationAddress: form.destinationAddress ? form.destinationAddress : undefined,
        sourceAddress: form.sourceAddress ? form.sourceAddress : undefined,
        version: selectedResident?.version,
        newHeadResidentId: needsHeadDecision && headSuccessor.newHeadResidentId
          ? headSuccessor.newHeadResidentId : undefined,
        endHousehold: needsHeadDecision && headSuccessor.endHousehold ? true : undefined,
      });
      setSuccess('Population change recorded and effective immediately.');
      setHeadSuccessor({ newHeadResidentId: 0, endHousehold: false });
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onExtend(event: FormEvent) {
    event.preventDefault();
    if (!extendTarget) return;
    setError(null);
    setSuccess(null);
    try {
      const resident = residents.find((r) => r.id === extendTarget.residentId);
      await populationChangeService.extendTemporaryResidence({
        residentId: extendTarget.residentId,
        householdId: extendTarget.householdId,
        newEndDate: extendEndDate,
        version: resident?.version,
      });
      setSuccess('Temporary residence extended.');
      setExtendTarget(null);
      setExtendEndDate('');
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onView(row: PopulationChange) {
    setError(null);
    try {
      setSelectedDetail(await populationChangeService.getById(row.id));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="page-title">Population Changes</h1>
      {error && <div className="error-box">{error}</div>}
      {success && <div className="success-box">{success}</div>}
      <div className="panel">
        <h2>New request</h2>
        <form className="form-grid" onSubmit={onSubmit}>
          <Field label="Resident">
            <select value={form.residentId} onChange={(e) => setForm({ ...form, residentId: Number(e.target.value) })} required>
              {residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
            </select>
          </Field>
          <Field label="Type">
            <select value={form.changeType} onChange={(e) => setForm({ ...form, changeType: e.target.value as PopulationChangeRequest['changeType'] })}>
              {CHANGE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Start date">
            <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
          </Field>
          <Field label="End date">
            <input type="date" value={form.endDate ?? ''} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </Field>
          <Field label="Reason">
            <input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </Field>
          <Field label="Destination address">
            <input value={form.destinationAddress} onChange={(e) => setForm({ ...form, destinationAddress: e.target.value })} />
          </Field>
          <Field label="Source address">
            <input value={form.sourceAddress} onChange={(e) => setForm({ ...form, sourceAddress: e.target.value })} />
          </Field>
          {needsHeadDecision && (
            <>
              <Field label="New head of household">
                <select
                  value={headSuccessor.newHeadResidentId}
                  onChange={(e) => setHeadSuccessor({ ...headSuccessor, newHeadResidentId: Number(e.target.value) })}
                >
                  <option value={0}>Select new head</option>
                  {headCandidates.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
                </select>
              </Field>
              <label className="checkbox-row">
                <input
                  type="checkbox" checked={headSuccessor.endHousehold}
                  onChange={(e) => setHeadSuccessor({ ...headSuccessor, endHousehold: e.target.checked })}
                />
                End the household instead
              </label>
            </>
          )}
          <button className="btn" type="submit">Submit request</button>
        </form>
      </div>

      {extendTarget && (
        <div className="panel">
          <h2>Extend temporary residence — {extendTarget.residentName ?? extendTarget.residentId}</h2>
          <p className="empty">
            Only within the 15-day window before the expected end date ({extendTarget.expectedEndDate ?? extendTarget.endDate ?? '—'});
            the new end date must be later and no more than 2 years after it.
          </p>
          <form className="form-grid" onSubmit={onExtend}>
            <Field label="New end date">
              <input type="date" value={extendEndDate} onChange={(e) => setExtendEndDate(e.target.value)} required />
            </Field>
            <button className="btn" type="submit">Confirm extension</button>
            <button className="btn secondary" type="button" onClick={() => setExtendTarget(null)}>Cancel</button>
          </form>
        </div>
      )}

      <div className="panel">
        <div className="toolbar">
          <Field label="Filter by resident">
            <select value={filterResidentId} onChange={(e) => void applyResidentFilter(Number(e.target.value))}>
              <option value={0}>All residents</option>
              {residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
            </select>
          </Field>
          <Field label="Filter by household">
            <select value={filterHouseholdId} onChange={(e) => void applyHouseholdFilter(Number(e.target.value))}>
              <option value={0}>All households</option>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </select>
          </Field>
        </div>
        <ResourceTable
          columns={[
            { key: 'residentName', label: 'Resident' },
            { key: 'householdCode', label: 'Household' },
            { key: 'changeType', label: 'Type' },
            { key: 'startDate', label: 'Start' },
            { key: 'endDate', label: 'End', render: (r) => r.endDate ?? r.expectedEndDate ?? '' },
            { key: 'isApproved', label: 'Approved', render: (r) => (r.isApproved ? 'Yes' : 'Pending') },
          ]}
          rows={items}
          extraActions={(row) => (
            <>
              <button type="button" className="btn small secondary" onClick={() => void onView(row)}>View</button>
              {row.changeType === 'TEMPORARY_RESIDENCE' && (
                <button
                  type="button" className="btn small"
                  onClick={() => { setExtendTarget(row); setExtendEndDate(''); }}
                >
                  Extend stay
                </button>
              )}
            </>
          )}
        />
      </div>

      {selectedDetail && (
        <div className="panel">
          <h2>Detail — {selectedDetail.changeType}</h2>
          <p>
            Resident: {selectedDetail.residentName ?? selectedDetail.residentId} · Household:{' '}
            {selectedDetail.householdCode ?? selectedDetail.householdId} · Apartment:{' '}
            {selectedDetail.apartmentNumber ?? '—'} · Start: {selectedDetail.startDate} · End:{' '}
            {selectedDetail.endDate ?? selectedDetail.expectedEndDate ?? '—'} · Reason: {selectedDetail.reason ?? '—'} ·
            Destination: {selectedDetail.destinationAddress ?? '—'} · Source: {selectedDetail.sourceAddress ?? '—'} ·
            Recorded by: {selectedDetail.createdBy ?? '—'}
          </p>
        </div>
      )}
    </div>
  );
}
