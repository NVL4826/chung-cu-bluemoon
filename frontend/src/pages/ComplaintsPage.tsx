import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { complaintService } from '../services/complaint.service';
import { errorMessage } from '../services/api';
import type { Complaint, ComplaintType } from '../types/domain';
import { COMPLAINT_STATUSES, COMPLAINT_TYPES } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import { Alert, Button, Card, Input, Typography } from 'antd';

function toIso(value: string): string | undefined {
  if (!value) return undefined;
  return value.length === 16 ? `${value}:00` : value;
}

export default function ComplaintsPage() {
  // FE-6: vai trò từ AuthContext — ADMIN quản trị, còn lại là kênh cư dân.
  const { isAdmin: adminMode } = useAuth();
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
        <Typography.Title
          level={1}
          style={{
            marginTop: 0,
            marginBottom: 16
          }}>My complaints</Typography.Title>
        {error && <Alert
          type='error'
          showIcon
          style={{
            marginBottom: 14
          }}
          message={error}></Alert>}
        {success && <Alert
          type='success'
          showIcon
          style={{
            marginBottom: 14
          }}
          message={success}></Alert>}
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>Submit a complaint or suggestion</Typography.Title>
          <form onSubmit={onSubmit} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label="Complaint type">
              <AppSelect value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ComplaintType })}>
                {COMPLAINT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </AppSelect>
            </Field>
            <Field label="Complaint title">
              <Input maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </Field>
            <Field label="Complaint content">
              <Input maxLength={5000} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} required />
            </Field>
            <Button htmlType='submit' type='primary'>Submit complaint</Button>
          </form>
        </Card>
        <Card style={{
          marginBottom: 18
        }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label="Filter title">
              <Input value={mineFilters.title} onChange={(e) => setMineFilters({ ...mineFilters, title: e.target.value })} />
            </Field>
            <Field label="From">
              <Input type="datetime-local" value={mineFilters.from} onChange={(e) => setMineFilters({ ...mineFilters, from: e.target.value })} />
            </Field>
            <Field label="To">
              <Input type="datetime-local" value={mineFilters.to} onChange={(e) => setMineFilters({ ...mineFilters, to: e.target.value })} />
            </Field>
            <Button onClick={() => void reloadMine()} htmlType='button' type='primary'>Search my complaints</Button>
          </div>
          <ResourceTable
            columns={columns}
            rows={items}
            extraActions={(row) => (
              <Button onClick={() => void onView(row)} htmlType='button' size='small'>View complaint</Button>
            )}
          />
        </Card>
        {detail && (
          <Card style={{
            marginBottom: 18
          }}>
            <Typography.Title
              level={2}
              style={{
                marginTop: 0
              }}>{detail.title}</Typography.Title>
            <Typography.Text type='secondary'>
              {detail.type} · {detail.status} · Household: {detail.householdLabel ?? ''}
              {detail.receivedBy ? ` · Received by ${detail.receivedBy}` : ''}
              {detail.processedBy ? ` · Processed by ${detail.processedBy}` : ''}
            </Typography.Text>
            <p>{detail.content}</p>
            {detail.response && <p>Response: {detail.response}</p>}
          </Card>
        )}
      </div>
    );
  }

  return (
    <div>
      <Typography.Title
        level={1}
        style={{
          marginTop: 0,
          marginBottom: 16
        }}>Complaints</Typography.Title>
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        message={error}></Alert>}
      {success && <Alert
        type='success'
        showIcon
        style={{
          marginBottom: 14
        }}
        message={success}></Alert>}
      {processing && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>Process complaint — {processing.complaint.title}</Typography.Title>
          <form onSubmit={onProcess} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label="Processing response">
              <Input
                maxLength={5000} value={processing.response}
                onChange={(e) => setProcessing({ ...processing, response: e.target.value })} required
              />
            </Field>
            <Button htmlType='submit' type='primary'>Confirm processing</Button>
            <Button onClick={() => setProcessing(null)} htmlType='button'>Cancel</Button>
          </form>
        </Card>
      )}
      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Filter status">
            <AppSelect value={adminFilters.status} onChange={(e) => setAdminFilters({ ...adminFilters, status: e.target.value })}>
              <option value="">All statuses</option>
              {COMPLAINT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </AppSelect>
          </Field>
          <Field label="Filter type">
            <AppSelect value={adminFilters.type} onChange={(e) => setAdminFilters({ ...adminFilters, type: e.target.value })}>
              <option value="">All types</option>
              {COMPLAINT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </AppSelect>
          </Field>
          <Field label="Filter title">
            <Input value={adminFilters.title} onChange={(e) => setAdminFilters({ ...adminFilters, title: e.target.value })} />
          </Field>
          <Field label="From">
            <Input type="datetime-local" value={adminFilters.from} onChange={(e) => setAdminFilters({ ...adminFilters, from: e.target.value })} />
          </Field>
          <Field label="To">
            <Input type="datetime-local" value={adminFilters.to} onChange={(e) => setAdminFilters({ ...adminFilters, to: e.target.value })} />
          </Field>
          <Field label="Apartment number">
            <Input value={adminFilters.apartmentNumber} onChange={(e) => setAdminFilters({ ...adminFilters, apartmentNumber: e.target.value })} />
          </Field>
          <Field label="Head name">
            <Input value={adminFilters.headName} onChange={(e) => setAdminFilters({ ...adminFilters, headName: e.target.value })} />
          </Field>
          <Button onClick={() => void reloadAdmin()} htmlType='button' type='primary'>Search complaints</Button>
        </div>
        <ResourceTable
          columns={columns}
          rows={items}
          extraActions={(row) => (
            <>
              <Button onClick={() => void onView(row)} htmlType='button' size='small'>View complaint</Button>
              {row.status === 'NOT_RECEIVED' && (
                <Button
                  onClick={() => void onReceive(row)}
                  htmlType='button'
                  size='small'
                  type='primary'>Receive complaint</Button>
              )}
              {row.status === 'RECEIVED' && (
                <Button
                  onClick={() => setProcessing({ complaint: row, response: '' })}
                  htmlType='button'
                  size='small'
                  type='primary'>
                  Process complaint
                </Button>
              )}
            </>
          )}
        />
      </Card>
      {detail && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>{detail.title}</Typography.Title>
          <Typography.Text type='secondary'>
            {detail.type} · {detail.status} · Household: {detail.householdLabel ?? ''}
            {detail.receivedBy ? ` · Received by ${detail.receivedBy}` : ''}
            {detail.processedBy ? ` · Processed by ${detail.processedBy}` : ''}
          </Typography.Text>
          <p>{detail.content}</p>
          {detail.response && <p>Response: {detail.response}</p>}
        </Card>
      )}
    </div>
  );
}
