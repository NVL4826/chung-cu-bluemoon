import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { TOKEN_KEY } from '../services/api';
import { complaintService } from '../services/complaint.service';
import { errorMessage } from '../services/api';
import type { Complaint, ComplaintType } from '../types/domain';
import { COMPLAINT_STATUSES, COMPLAINT_TYPES } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

/** UC054-056: vai trò từ claim roles trong JWT — ADMIN quản trị, còn lại là kênh cư dân. */
function jwtRoles(): string[] {
  try {
    const token = localStorage.getItem(TOKEN_KEY) ?? '';
    const payload = token.split('.')[1];
    if (!payload) return [];
    const parsed = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { roles?: string[] };
    return parsed.roles ?? [];
  } catch {
    return [];
  }
}

function toIso(value: string): string | undefined {
  if (!value) return undefined;
  return value.length === 16 ? `${value}:00` : value;
}

export default function ComplaintsPage() {
  const [adminMode] = useState(() => jwtRoles().includes('ADMIN'));
  const [items, setItems] = useState<Complaint[]>([]);
  const [detail, setDetail] = useState<Complaint | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [form, setForm] = useState<{ type: ComplaintType; title: string; content: string }>({
    type: 'COMPLAINT', title: '', content: '',
  });
  const [mineFilters, setMineFilters] = useState({ title: '', from: '', to: '' });
  const [adminFilters, setAdminFilters] = useState({
    status: '', type: '', title: '', from: '', to: '', apartmentNumber: '', headName: '',
  });
  const [processing, setProcessing] = useState<{ complaint: Complaint; response: string } | null>(null);

  const reloadMine = useCallback(async () => {
    setError(null);
    try {
      setItems(await complaintService.listMine({
        ...(mineFilters.title.trim() ? { title: mineFilters.title.trim() } : {}),
        ...(toIso(mineFilters.from) ? { from: toIso(mineFilters.from) } : {}),
        ...(toIso(mineFilters.to) ? { to: toIso(mineFilters.to) } : {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [mineFilters]);

  const reloadAdmin = useCallback(async () => {
    setError(null);
    try {
      setItems(await complaintService.listForAdmin({
        ...(adminFilters.status ? { status: adminFilters.status } : {}),
        ...(adminFilters.type ? { type: adminFilters.type } : {}),
        ...(adminFilters.title.trim() ? { title: adminFilters.title.trim() } : {}),
        ...(toIso(adminFilters.from) ? { from: toIso(adminFilters.from) } : {}),
        ...(toIso(adminFilters.to) ? { to: toIso(adminFilters.to) } : {}),
        ...(adminFilters.apartmentNumber.trim() ? { apartmentNumber: adminFilters.apartmentNumber.trim() } : {}),
        ...(adminFilters.headName.trim() ? { headName: adminFilters.headName.trim() } : {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [adminFilters]);

  useEffect(() => {
    if (adminMode) {
      void reloadAdmin();
    } else {
      void reloadMine();
    }
  }, [adminMode, reloadAdmin, reloadMine]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await complaintService.submit({
        type: form.type, title: form.title.trim(), content: form.content.trim(),
      });
      setSuccess('Complaint submitted.');
      setForm({ type: 'COMPLAINT', title: '', content: '' });
      await reloadMine();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onReceive(complaint: Complaint) {
    setError(null);
    setSuccess(null);
    try {
      await complaintService.receive(complaint.id);
      setSuccess('Complaint received.');
      await reloadAdmin();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onProcess(event: FormEvent) {
    event.preventDefault();
    if (!processing) return;
    setError(null);
    setSuccess(null);
    try {
      await complaintService.process(processing.complaint.id, { response: processing.response.trim() });
      setSuccess('Complaint processed.');
      setProcessing(null);
      await reloadAdmin();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onView(complaint: Complaint) {
    setError(null);
    try {
      setDetail(adminMode ? await complaintService.getForAdmin(complaint.id) : await complaintService.getMine(complaint.id));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const columns = [
    { key: 'title', label: 'Title' },
    { key: 'type', label: 'Type' },
    { key: 'householdLabel', label: 'Household', render: (r: Complaint) => r.householdLabel ?? '' },
    { key: 'status', label: 'Status' },
    { key: 'submittedAt', label: 'Submitted at' },
    { key: 'submittedBy', label: 'Submitted by' },
  ];

  if (!adminMode) {
    return (
      <div>
        <h1 className="page-title">My complaints</h1>
        {error && <div className="error-box">{error}</div>}
        {success && <div className="success-box">{success}</div>}
        <div className="panel">
          <h2>Submit a complaint or suggestion</h2>
          <form className="form-grid" onSubmit={onSubmit}>
            <Field label="Complaint type">
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ComplaintType })}>
                {COMPLAINT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Complaint title">
              <input maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </Field>
            <Field label="Complaint content">
              <input maxLength={5000} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} required />
            </Field>
            <button className="btn" type="submit">Submit complaint</button>
          </form>
        </div>
        <div className="panel">
          <div className="form-grid">
            <Field label="Filter title">
              <input value={mineFilters.title} onChange={(e) => setMineFilters({ ...mineFilters, title: e.target.value })} />
            </Field>
            <Field label="From">
              <input type="datetime-local" value={mineFilters.from} onChange={(e) => setMineFilters({ ...mineFilters, from: e.target.value })} />
            </Field>
            <Field label="To">
              <input type="datetime-local" value={mineFilters.to} onChange={(e) => setMineFilters({ ...mineFilters, to: e.target.value })} />
            </Field>
            <button className="btn" type="button" onClick={() => void reloadMine()}>Search my complaints</button>
          </div>
          <ResourceTable
            columns={columns}
            rows={items}
            extraActions={(row) => (
              <button type="button" className="btn small secondary" onClick={() => void onView(row)}>View complaint</button>
            )}
          />
        </div>
        {detail && (
          <div className="panel">
            <h2>{detail.title}</h2>
            <p className="empty">
              {detail.type} · {detail.status} · Household: {detail.householdLabel ?? ''}
              {detail.receivedBy ? ` · Received by ${detail.receivedBy}` : ''}
              {detail.processedBy ? ` · Processed by ${detail.processedBy}` : ''}
            </p>
            <p>{detail.content}</p>
            {detail.response && <p>Response: {detail.response}</p>}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">Complaints</h1>
      {error && <div className="error-box">{error}</div>}
      {success && <div className="success-box">{success}</div>}
      {processing && (
        <div className="panel">
          <h2>Process complaint — {processing.complaint.title}</h2>
          <form className="form-grid" onSubmit={onProcess}>
            <Field label="Processing response">
              <input
                maxLength={5000} value={processing.response}
                onChange={(e) => setProcessing({ ...processing, response: e.target.value })} required
              />
            </Field>
            <button className="btn" type="submit">Confirm processing</button>
            <button className="btn secondary" type="button" onClick={() => setProcessing(null)}>Cancel</button>
          </form>
        </div>
      )}
      <div className="panel">
        <div className="form-grid">
          <Field label="Filter status">
            <select value={adminFilters.status} onChange={(e) => setAdminFilters({ ...adminFilters, status: e.target.value })}>
              <option value="">All statuses</option>
              {COMPLAINT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Filter type">
            <select value={adminFilters.type} onChange={(e) => setAdminFilters({ ...adminFilters, type: e.target.value })}>
              <option value="">All types</option>
              {COMPLAINT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Filter title">
            <input value={adminFilters.title} onChange={(e) => setAdminFilters({ ...adminFilters, title: e.target.value })} />
          </Field>
          <Field label="From">
            <input type="datetime-local" value={adminFilters.from} onChange={(e) => setAdminFilters({ ...adminFilters, from: e.target.value })} />
          </Field>
          <Field label="To">
            <input type="datetime-local" value={adminFilters.to} onChange={(e) => setAdminFilters({ ...adminFilters, to: e.target.value })} />
          </Field>
          <Field label="Apartment number">
            <input value={adminFilters.apartmentNumber} onChange={(e) => setAdminFilters({ ...adminFilters, apartmentNumber: e.target.value })} />
          </Field>
          <Field label="Head name">
            <input value={adminFilters.headName} onChange={(e) => setAdminFilters({ ...adminFilters, headName: e.target.value })} />
          </Field>
          <button className="btn" type="button" onClick={() => void reloadAdmin()}>Search complaints</button>
        </div>
        <ResourceTable
          columns={columns}
          rows={items}
          extraActions={(row) => (
            <>
              <button type="button" className="btn small secondary" onClick={() => void onView(row)}>View complaint</button>
              {row.status === 'NOT_RECEIVED' && (
                <button type="button" className="btn small" onClick={() => void onReceive(row)}>Receive complaint</button>
              )}
              {row.status === 'RECEIVED' && (
                <button
                  type="button" className="btn small"
                  onClick={() => setProcessing({ complaint: row, response: '' })}
                >
                  Process complaint
                </button>
              )}
            </>
          )}
        />
      </div>
      {detail && (
        <div className="panel">
          <h2>{detail.title}</h2>
          <p className="empty">
            {detail.type} · {detail.status} · Household: {detail.householdLabel ?? ''}
            {detail.receivedBy ? ` · Received by ${detail.receivedBy}` : ''}
            {detail.processedBy ? ` · Processed by ${detail.processedBy}` : ''}
          </p>
          <p>{detail.content}</p>
          {detail.response && <p>Response: {detail.response}</p>}
        </div>
      )}
    </div>
  );
}
