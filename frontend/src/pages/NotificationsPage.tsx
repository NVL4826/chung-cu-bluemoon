import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { TOKEN_KEY } from '../services/api';
import { notificationService, type SendNotificationRequest } from '../services/notification.service';
import { householdService } from '../services/household.service';
import { feeBatchService } from '../services/feeBatch.service';
import { errorMessage } from '../services/api';
import type { FeeBatch, Household, NotificationAudience, NotificationRecord } from '../types/domain';
import { NOTIFICATION_AUDIENCES } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

/** UC051-053: vai trò từ claim roles trong JWT — ADMIN quản trị, còn lại xem hộp thư của mình. */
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

export default function NotificationsPage() {
  const [adminMode] = useState(() => jwtRoles().includes('ADMIN'));
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [detail, setDetail] = useState<NotificationRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [feeBatches, setFeeBatches] = useState<FeeBatch[]>([]);

  const [form, setForm] = useState({
    title: '', content: '', audience: 'ALL' as NotificationAudience,
    householdId: 0, feeBatchId: 0,
  });
  const [previewed, setPreviewed] = useState(false);
  const [adminFilters, setAdminFilters] = useState({
    audience: '', active: '', title: '', from: '', to: '', householdId: 0,
  });
  const [mineFilters, setMineFilters] = useState({ title: '', from: '', to: '' });

  const reloadAdmin = useCallback(async () => {
    setError(null);
    try {
      setItems(await notificationService.listForAdmin({
        ...(adminFilters.audience ? { audience: adminFilters.audience } : {}),
        ...(adminFilters.active !== '' ? { active: adminFilters.active === 'true' } : {}),
        ...(adminFilters.title.trim() ? { title: adminFilters.title.trim() } : {}),
        ...(toIso(adminFilters.from) ? { from: toIso(adminFilters.from) } : {}),
        ...(toIso(adminFilters.to) ? { to: toIso(adminFilters.to) } : {}),
        ...(adminFilters.householdId ? { householdId: adminFilters.householdId } : {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [adminFilters]);

  const reloadMine = useCallback(async () => {
    setError(null);
    try {
      setItems(await notificationService.listMine({
        ...(mineFilters.title.trim() ? { title: mineFilters.title.trim() } : {}),
        ...(toIso(mineFilters.from) ? { from: toIso(mineFilters.from) } : {}),
        ...(toIso(mineFilters.to) ? { to: toIso(mineFilters.to) } : {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [mineFilters]);

  useEffect(() => {
    if (adminMode) {
      void reloadAdmin();
      householdService.listAll().then(setHouseholds).catch(() => undefined);
      feeBatchService.list().then(setFeeBatches).catch(() => undefined);
    } else {
      void reloadMine();
    }
  }, [adminMode, reloadAdmin, reloadMine]);

  function buildPayload(): SendNotificationRequest {
    return {
      title: form.title.trim(),
      content: form.content.trim(),
      audience: form.audience,
      ...(form.audience === 'HOUSEHOLD' && form.householdId ? { householdId: form.householdId } : {}),
      ...(form.feeBatchId ? { feeBatchId: form.feeBatchId } : {}),
    };
  }

  async function onSend(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await notificationService.send(buildPayload());
      setSuccess('Notification sent.');
      setPreviewed(false);
      setForm({ title: '', content: '', audience: 'ALL', householdId: 0, feeBatchId: 0 });
      await reloadAdmin();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onRetract(note: NotificationRecord) {
    setError(null);
    setSuccess(null);
    try {
      await notificationService.retract(note.id);
      setSuccess('Notification retracted.');
      await reloadAdmin();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onView(note: NotificationRecord) {
    setError(null);
    try {
      setDetail(adminMode ? await notificationService.getForAdmin(note.id) : await notificationService.getMine(note.id));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const householdLabel = (id: number) => {
    const found = households.find((h) => h.id === id);
    return found ? `${found.householdCode} - ${found.apartmentNumber}` : String(id);
  };
  const feeBatchName = (id: number) => feeBatches.find((b) => b.id === id)?.name ?? String(id);

  const columns = [
    { key: 'title', label: 'Title' },
    { key: 'audience', label: 'Audience' },
    {
      key: 'householdLabel', label: 'Household',
      render: (r: NotificationRecord) => r.householdLabel ?? (r.householdId ? householdLabel(r.householdId) : ''),
    },
    { key: 'sentAt', label: 'Sent at' },
    { key: 'active', label: 'Active', render: (r: NotificationRecord) => (r.active ? 'Yes' : 'No') },
  ];

  const detailPanel = detail && (
    <div className="panel">
      <h2>{detail.title}</h2>
      <p className="empty">
        Audience: {detail.audience}
        {detail.householdLabel ? ` · Household: ${detail.householdLabel}` : ''}
        {detail.feeBatchName ? ` · Fee batch: ${detail.feeBatchName}` : ''}
        {detail.sentAt ? ` · Sent at ${detail.sentAt}` : ''}
        {detail.retractedAt ? ` · Retracted at ${detail.retractedAt}` : ''}
      </p>
      <p>{detail.content}</p>
    </div>
  );

  if (!adminMode) {
    return (
      <div>
        <h1 className="page-title">My notifications</h1>
        {error && <div className="error-box">{error}</div>}
        {success && <div className="success-box">{success}</div>}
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
            <button className="btn" type="button" onClick={() => void reloadMine()}>Search my notifications</button>
          </div>
          <ResourceTable
            columns={columns}
            rows={items}
            extraActions={(row) => (
              <button type="button" className="btn small secondary" onClick={() => void onView(row)}>View notification</button>
            )}
          />
        </div>
        {detailPanel}
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">Notifications</h1>
      {error && <div className="error-box">{error}</div>}
      {success && <div className="success-box">{success}</div>}
      <div className="panel">
        <h2>Send notification</h2>
        <form className="form-grid" onSubmit={onSend}>
          <Field label="Notification title">
            <input
              maxLength={200} value={form.title}
              onChange={(e) => { setForm({ ...form, title: e.target.value }); setPreviewed(false); }} required
            />
          </Field>
          <Field label="Notification content">
            <input
              maxLength={5000} value={form.content}
              onChange={(e) => { setForm({ ...form, content: e.target.value }); setPreviewed(false); }} required
            />
          </Field>
          <Field label="Audience">
            <select
              value={form.audience}
              onChange={(e) => { setForm({ ...form, audience: e.target.value as NotificationAudience }); setPreviewed(false); }}
            >
              {NOTIFICATION_AUDIENCES.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </Field>
          {form.audience === 'HOUSEHOLD' && (
            <Field label="Target household">
              <select
                value={form.householdId}
                onChange={(e) => { setForm({ ...form, householdId: Number(e.target.value) }); setPreviewed(false); }}
                required
              >
                <option value={0}>Select household</option>
                {households.map((h) => (
                  <option key={h.id} value={h.id}>{h.householdCode} - {h.apartmentNumber}</option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Related fee batch (optional)">
            <select
              value={form.feeBatchId}
              onChange={(e) => { setForm({ ...form, feeBatchId: Number(e.target.value) }); setPreviewed(false); }}
            >
              <option value={0}>None</option>
              {feeBatches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <button className="btn secondary" type="button" onClick={() => setPreviewed(true)}>Preview notification</button>
          <button className="btn" type="submit">Send notification</button>
        </form>
        {previewed && (
          <div className="panel">
            <h2>Preview</h2>
            <p className="empty">
              Audience: {form.audience}
              {form.audience === 'HOUSEHOLD' && form.householdId ? ` · Household: ${householdLabel(form.householdId)}` : ''}
              {form.feeBatchId ? ` · Fee batch: ${feeBatchName(form.feeBatchId)}` : ''}
            </p>
            <p><strong>{form.title}</strong></p>
            <p>{form.content}</p>
          </div>
        )}
      </div>
      <div className="panel">
        <div className="form-grid">
          <Field label="Filter audience">
            <select value={adminFilters.audience} onChange={(e) => setAdminFilters({ ...adminFilters, audience: e.target.value })}>
              <option value="">All audiences</option>
              {NOTIFICATION_AUDIENCES.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </Field>
          <Field label="Filter active">
            <select value={adminFilters.active} onChange={(e) => setAdminFilters({ ...adminFilters, active: e.target.value })}>
              <option value="">All</option>
              <option value="true">Active</option>
              <option value="false">Retracted</option>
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
          <Field label="Filter household">
            <select value={adminFilters.householdId} onChange={(e) => setAdminFilters({ ...adminFilters, householdId: Number(e.target.value) })}>
              <option value={0}>All households</option>
              {households.map((h) => (
                <option key={h.id} value={h.id}>{h.householdCode} - {h.apartmentNumber}</option>
              ))}
            </select>
          </Field>
          <button className="btn" type="button" onClick={() => void reloadAdmin()}>Search notifications</button>
        </div>
        <ResourceTable
          columns={columns}
          rows={items}
          extraActions={(row) => (
            <>
              <button type="button" className="btn small secondary" onClick={() => void onView(row)}>View notification</button>
              {row.active && (
                <button type="button" className="btn small danger" onClick={() => void onRetract(row)}>Retract notification</button>
              )}
            </>
          )}
        />
      </div>
      {detailPanel}
    </div>
  );
}
