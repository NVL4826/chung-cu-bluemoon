import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { notificationService, type SendNotificationRequest } from '../services/notification.service';
import { householdService } from '../services/household.service';
import { feeBatchService } from '../services/feeBatch.service';
import { errorMessage } from '../services/api';
import type { FeeBatch, Household, NotificationAudience, NotificationRecord } from '../types/domain';
import { NOTIFICATION_AUDIENCES } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { Alert, Button, Card, Form, Input, Modal, Select, Tabs, Typography } from 'antd';

function toIso(value: string): string | undefined {
  if (!value) return undefined;
  return value.length === 16 ? `${value}:00` : value;
}

export default function NotificationsPage() {
  // FE-6: vai trò từ AuthContext — ADMIN quản trị, còn lại xem hộp thư của mình.
  const { isAdmin: adminMode } = useAuth();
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
  const [sendForm] = Form.useForm();
  const watchedAudience = Form.useWatch('audience', sendForm) as NotificationAudience | undefined;
  const [adminFilters, setAdminFilters] = useState({
    audience: '', active: '', title: '', from: '', to: '', householdId: 0,
  });
  const [mineFilters, setMineFilters] = useState({ title: '', from: '', to: '' });
  const [retractTarget, setRetractTarget] = useState<NotificationRecord | null>(null);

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

  function buildPayload(values: typeof form): SendNotificationRequest {
    return {
      title: values.title.trim(),
      content: values.content.trim(),
      audience: values.audience,
      ...(values.audience === 'HOUSEHOLD' && values.householdId ? { householdId: values.householdId } : {}),
      ...(values.feeBatchId ? { feeBatchId: values.feeBatchId } : {}),
    };
  }

  async function onSend(values: typeof form) {
    setError(null);
    setSuccess(null);
    try {
      await notificationService.send(buildPayload(values));
      setSuccess('Notification sent.');
      setPreviewed(false);
      setForm({ title: '', content: '', audience: 'ALL', householdId: 0, feeBatchId: 0 });
      sendForm.resetFields();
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
    <Card style={{
      marginBottom: 18
    }}>
      <Typography.Title
        level={2}
        style={{
          marginTop: 0
        }}>{detail.title}</Typography.Title>
      <Typography.Text type='secondary'>
        Audience: {detail.audience}
        {detail.householdLabel ? ` · Household: ${detail.householdLabel}` : ''}
        {detail.feeBatchName ? ` · Fee batch: ${detail.feeBatchName}` : ''}
        {detail.sentAt ? ` · Sent at ${detail.sentAt}` : ''}
        {detail.retractedAt ? ` · Retracted at ${detail.retractedAt}` : ''}
      </Typography.Text>
      <p>{detail.content}</p>
    </Card>
  );

  if (!adminMode) {
    return (
      <div>
        <PageHeader title="My notifications" />
        {error && <Alert
          type='error'
          showIcon
          style={{
            marginBottom: 14
          }}
          title={error}></Alert>}
        {success && <Alert
          type='success'
          showIcon
          style={{
            marginBottom: 14
          }}
          title={success}></Alert>}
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
              <AppDatePicker picker="datetime" value={mineFilters.from} onChange={(e) => setMineFilters({ ...mineFilters, from: e.target.value })} />
            </Field>
            <Field label="To">
              <AppDatePicker picker="datetime" value={mineFilters.to} onChange={(e) => setMineFilters({ ...mineFilters, to: e.target.value })} />
            </Field>
            <Button onClick={() => void reloadMine()} htmlType='button' type='primary'>Search my notifications</Button>
          </div>
        </Card>
        <Card style={{
          marginBottom: 18
        }}>
          <ResourceTable
            columns={columns}
            rows={items}
            extraActions={(row) => (
              <Button onClick={() => void onView(row)} htmlType='button' size='small'>View notification</Button>
            )}
          />
        </Card>
        {detailPanel}
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Notifications" />
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        title={error}></Alert>}
      {success && <Alert
        type='success'
        showIcon
        style={{
          marginBottom: 14
        }}
        title={success}></Alert>}
      <Tabs
        defaultActiveKey="notifications"
        items={[
          {
            key: 'notifications', label: 'Notifications',
            children: (
              <>
      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Filter audience">
            <AppSelect value={adminFilters.audience} onChange={(e) => setAdminFilters({ ...adminFilters, audience: e.target.value })}>
              <option value="">All audiences</option>
              {NOTIFICATION_AUDIENCES.map((a) => <option key={a} value={a}>{a}</option>)}
            </AppSelect>
          </Field>
          <Field label="Filter active">
            <AppSelect value={adminFilters.active} onChange={(e) => setAdminFilters({ ...adminFilters, active: e.target.value })}>
              <option value="">All</option>
              <option value="true">Active</option>
              <option value="false">Retracted</option>
            </AppSelect>
          </Field>
          <Field label="Filter title">
            <Input value={adminFilters.title} onChange={(e) => setAdminFilters({ ...adminFilters, title: e.target.value })} />
          </Field>
          <Field label="From">
            <AppDatePicker picker="datetime" value={adminFilters.from} onChange={(e) => setAdminFilters({ ...adminFilters, from: e.target.value })} />
          </Field>
          <Field label="To">
            <AppDatePicker picker="datetime" value={adminFilters.to} onChange={(e) => setAdminFilters({ ...adminFilters, to: e.target.value })} />
          </Field>
          <Field label="Filter household">
            <AppSelect value={adminFilters.householdId} onChange={(e) => setAdminFilters({ ...adminFilters, householdId: Number(e.target.value) })}>
              <option value={0}>All households</option>
              {households.map((h) => (
                <option key={h.id} value={h.id}>{h.householdCode} - {h.apartmentNumber}</option>
              ))}
            </AppSelect>
          </Field>
          <Button onClick={() => void reloadAdmin()} htmlType='button' type='primary'>Search notifications</Button>
        </div>
      </Card>
      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          columns={columns}
          rows={items}
          extraActions={(row) => (
            <>
              <Button onClick={() => void onView(row)} htmlType='button' size='small'>View notification</Button>
              {row.active && (
                <Button onClick={() => setRetractTarget(row)} htmlType='button' size='small' danger>Retract notification</Button>
              )}
            </>
          )}
        />
      </Card>
              </>
            ),
          },
          {
            key: 'send', label: 'Send notification',
            children: (
      <Card style={{
        marginBottom: 18
      }}>
        <Form
          form={sendForm}
          name="sendNotification"
          layout="vertical"
          initialValues={{ audience: 'ALL', householdId: 0, feeBatchId: 0 }}
          onValuesChange={(_changed, all) => {
            setForm({
              title: all.title ?? '', content: all.content ?? '',
              audience: (all.audience ?? 'ALL') as NotificationAudience,
              householdId: Number(all.householdId ?? 0), feeBatchId: Number(all.feeBatchId ?? 0),
            });
            setPreviewed(false);
          }}
          onFinish={(v) => void onSend({
            title: v.title ?? '', content: v.content ?? '',
            audience: (v.audience ?? 'ALL') as NotificationAudience,
            householdId: Number(v.householdId ?? 0), feeBatchId: Number(v.feeBatchId ?? 0),
          })}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}
        >
          <Form.Item label="Notification title" name="title" rules={[{ required: true, message: 'Notification title' }]} style={{ marginBottom: 0 }}>
            <Input maxLength={200} />
          </Form.Item>
          <Form.Item label="Notification content" name="content" rules={[{ required: true, message: 'Notification content' }]} style={{ marginBottom: 0 }}>
            <Input maxLength={5000} />
          </Form.Item>
          <Form.Item label="Audience" name="audience" rules={[{ required: true, message: 'Audience' }]} style={{ marginBottom: 0 }}>
            <Select options={NOTIFICATION_AUDIENCES.map((a) => ({ value: a, label: a }))} />
          </Form.Item>
          {(watchedAudience ?? form.audience) === 'HOUSEHOLD' && (
            <Form.Item
              label="Target household"
              name="householdId"
              rules={[{
                validator: (_, value: number) => (value ? Promise.resolve() : Promise.reject(new Error('Target household'))),
              }]}
              style={{ marginBottom: 0 }}
            >
              <Select options={[
                { value: 0, label: 'Select household' },
                ...households.map((h) => ({ value: h.id, label: `${h.householdCode} - ${h.apartmentNumber}` })),
              ]} />
            </Form.Item>
          )}
          <Form.Item label="Related fee batch (optional)" name="feeBatchId" style={{ marginBottom: 0 }}>
            <Select options={[
              { value: 0, label: 'None' },
              ...feeBatches.map((b) => ({ value: b.id, label: b.name })),
            ]} />
          </Form.Item>
          <Button onClick={() => setPreviewed(true)} htmlType='button'>Preview notification</Button>
          <Button htmlType='submit' type='primary'>Send notification</Button>
        </Form>
        {previewed && (
          <Card style={{
            marginBottom: 18
          }}>
            <Typography.Title
              level={2}
              style={{
                marginTop: 0
              }}>Preview</Typography.Title>
            <Typography.Text type='secondary'>
              Audience: {form.audience}
              {form.audience === 'HOUSEHOLD' && form.householdId ? ` · Household: ${householdLabel(form.householdId)}` : ''}
              {form.feeBatchId ? ` · Fee batch: ${feeBatchName(form.feeBatchId)}` : ''}
            </Typography.Text>
            <p><strong>{form.title}</strong></p>
            <p>{form.content}</p>
          </Card>
        )}
      </Card>
            ),
          },
        ]}
      />

      <Modal
        open={retractTarget !== null}
        title="Retract notification"
        onOk={() => { const note = retractTarget; setRetractTarget(null); if (note) void onRetract(note); }}
        onCancel={() => setRetractTarget(null)}
        okText="Confirm retract"
        okType="danger"
        cancelText="Cancel"
        destroyOnHidden
      >
        <Typography.Text>
          Retract notification{retractTarget ? ` "${retractTarget.title}"` : ''}? It will no longer be visible to recipients.
        </Typography.Text>
      </Modal>
      {detailPanel}
    </div>
  );
}
