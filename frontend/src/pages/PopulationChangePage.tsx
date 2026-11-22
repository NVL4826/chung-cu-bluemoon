import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { populationChangeService, type PopulationChangeRequest } from '../services/populationChange.service';
import { residentService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { PopulationChange, Resident } from '../types/domain';
import { CHANGE_TYPES } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

export default function PopulationChangePage() {
  const [items, setItems] = useState<PopulationChange[]>([]);
  const [residents, setResidents] = useState<Resident[]>([]);
  const [onlyPending, setOnlyPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState<PopulationChangeRequest>({
    residentId: 0, changeType: 'MOVE_IN', startDate: '', endDate: '', reason: '',
    destinationAddress: '', sourceAddress: '',
  });

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [changes, residentPage] = await Promise.all([
        onlyPending ? populationChangeService.pending() : populationChangeService.list(0, 100).then((p) => p.content),
        residentService.list(0, 200),
      ]);
      setItems(changes);
      setResidents(residentPage.content);
      setForm((current) => (current.residentId === 0 && residentPage.content[0]
        ? { ...current, residentId: residentPage.content[0].id }
        : current));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [onlyPending]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await populationChangeService.create({
        ...form,
        residentId: Number(form.residentId),
        endDate: form.endDate ? form.endDate : undefined,
        reason: form.reason ? form.reason : undefined,
        destinationAddress: form.destinationAddress ? form.destinationAddress : undefined,
        sourceAddress: form.sourceAddress ? form.sourceAddress : undefined,
      });
      setSuccess('Population change created and awaiting approval.');
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function act(action: (id: number) => Promise<unknown>, id: number) {
    setError(null);
    action(id).then(reload).catch((err) => setError(errorMessage(err)));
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
          <button className="btn" type="submit">Submit request</button>
        </form>
      </div>
      <div className="panel">
        <div className="toolbar">
          <label className="checkbox-row">
            <input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} />
            Pending only
          </label>
        </div>
        <ResourceTable
          columns={[
            { key: 'residentName', label: 'Resident' },
            { key: 'householdCode', label: 'Household' },
            { key: 'changeType', label: 'Type' },
            { key: 'startDate', label: 'Start' },
            { key: 'endDate', label: 'End' },
            { key: 'isApproved', label: 'Approved', render: (r) => (r.isApproved ? 'Yes' : 'Pending') },
          ]}
          rows={items}
          onDelete={async (row) => act(populationChangeService.remove, row.id)}
          extraActions={(row) => !row.isApproved ? (
            <>
              <button type="button" className="btn small" onClick={() => act(populationChangeService.approve, row.id)}>Approve</button>
              <button type="button" className="btn small danger" onClick={() => act(populationChangeService.reject, row.id)}>Reject</button>
            </>
          ) : null}
        />
      </div>
    </div>
  );
}
