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
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Form, Input, Modal, Select, Tabs, Typography } from 'antd';

function toIso(value: string): string | undefined {
  if (!value) return undefined;
  return value.length === 16 ? `${value}:00` : value;
}

export default function NotificationsPage() {
  const { t } = useLocale();
  const N = t.pages.notifications;
  const audienceLabel = (v: string): string =>
    (v === 'ALL' ? N.audAll : v === 'HOUSEHOLD' ? N.audHousehold : v === 'FEE_BATCH' ? N.audFeeBatch : v);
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
      setSuccess(N.sent);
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
      setSuccess(N.retracted);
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
    { key: 'title', label: N.notifTitle },
    { key: 'audience', label: N.audience, render: (r: NotificationRecord) => audienceLabel(r.audience) },
    {
      key: 'householdLabel', label: t.common.household,
      render: (r: NotificationRecord) => r.householdLabel ?? (r.householdId ? householdLabel(r.householdId) : ''),
    },
    { key: 'sentAt', label: N.sentAt },
    { key: 'active', label: N.activeCol, render: (r: NotificationRecord) => (r.active ? t.common.yes : t.common.no) },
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
        {N.audience}: {audienceLabel(detail.audience)}
        {detail.householdLabel ? ` · ${N.householdWord}: ${detail.householdLabel}` : ''}
        {detail.feeBatchName ? ` · ${N.feeBatchWord}: ${detail.feeBatchName}` : ''}
        {detail.sentAt ? ` · ${N.sentAtWord} ${detail.sentAt}` : ''}
        {detail.retractedAt ? ` · ${N.retractedAtWord} ${detail.retractedAt}` : ''}
      </Typography.Text>
      <p>{detail.content}</p>
    </Card>
  );

  if (!adminMode) {
    return (
      <div>
        <PageHeader title={t.pages.notifications.myTitle} />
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
            <Field label={t.pages.notifications.filterTitle}>
              <Input value={mineFilters.title} onChange={(e) => setMineFilters({ ...mineFilters, title: e.target.value })} />
            </Field>
            <Field label={t.pages.notifications.from}>
              <AppDatePicker picker="datetime" value={mineFilters.from} onChange={(e) => setMineFilters({ ...mineFilters, from: e.target.value })} />
            </Field>
            <Field label={t.pages.notifications.to}>
              <AppDatePicker picker="datetime" value={mineFilters.to} onChange={(e) => setMineFilters({ ...mineFilters, to: e.target.value })} />
            </Field>
            <Button onClick={() => void reloadMine()} htmlType='button' type='primary'>{t.pages.notifications.searchMine}</Button>
          </div>
        </Card>
        <Card style={{
          marginBottom: 18
        }}>
          <ResourceTable
            columns={columns}
            rows={items}
            extraActions={(row) => (
              <Button onClick={() => void onView(row)} htmlType='button' size='small'>{t.pages.notifications.viewNotification}</Button>
            )}
          />
        </Card>
        {detailPanel}
      </div>
    );
  }

  return (
    <div>
      <PageHeader title={t.pages.notifications.notificationsTab} />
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
            key: 'notifications', label: t.pages.notifications.notificationsTab,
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
          <Field label={t.pages.notifications.filterAudience}>
            <AppSelect value={adminFilters.audience} onChange={(e) => setAdminFilters({ ...adminFilters, audience: e.target.value })}>
              <option value="">{t.pages.notifications.allAudiences}</option>
              {NOTIFICATION_AUDIENCES.map((a) => <option key={a} value={a}>{audienceLabel(a)}</option>)}
            </AppSelect>
          </Field>
          <Field label={t.pages.notifications.filterActive}>
            <AppSelect value={adminFilters.active} onChange={(e) => setAdminFilters({ ...adminFilters, active: e.target.value })}>
              <option value="">{t.common.all}</option>
              <option value="true">{t.pages.notifications.activeOption}</option>
              <option value="false">{t.pages.notifications.retractedOption}</option>
            </AppSelect>
          </Field>
          <Field label={t.pages.notifications.filterTitle}>
            <Input value={adminFilters.title} onChange={(e) => setAdminFilters({ ...adminFilters, title: e.target.value })} />
          </Field>
          <Field label={t.pages.notifications.from}>
            <AppDatePicker picker="datetime" value={adminFilters.from} onChange={(e) => setAdminFilters({ ...adminFilters, from: e.target.value })} />
          </Field>
          <Field label={t.pages.notifications.to}>
            <AppDatePicker picker="datetime" value={adminFilters.to} onChange={(e) => setAdminFilters({ ...adminFilters, to: e.target.value })} />
          </Field>
          <Field label={t.pages.notifications.filterHousehold}>
            <AppSelect value={adminFilters.householdId} onChange={(e) => setAdminFilters({ ...adminFilters, householdId: Number(e.target.value) })}>
              <option value={0}>{t.pages.notifications.allHouseholds}</option>
              {households.map((h) => (
                <option key={h.id} value={h.id}>{h.householdCode} - {h.apartmentNumber}</option>
              ))}
            </AppSelect>
          </Field>
          <Button onClick={() => void reloadAdmin()} htmlType='button' type='primary'>{t.pages.notifications.searchNotifications}</Button>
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
              <Button onClick={() => void onView(row)} htmlType='button' size='small'>{t.pages.notifications.viewNotification}</Button>
              {row.active && (
                <Button onClick={() => setRetractTarget(row)} htmlType='button' size='small' danger>{t.pages.notifications.retractNotification}</Button>
              )}
            </>
          )}
        />
      </Card>
              </>
            ),
          },
          {
            key: 'send', label: t.pages.notifications.sendTab,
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
          <Form.Item label={t.pages.notifications.notifTitle} name="title" rules={[{ required: true, message: t.pages.notifications.notifTitle }]} style={{ marginBottom: 0 }}>
            <Input maxLength={200} />
          </Form.Item>
          <Form.Item label={t.pages.notifications.notifContent} name="content" rules={[{ required: true, message: t.pages.notifications.notifContent }]} style={{ marginBottom: 0 }}>
            <Input maxLength={5000} />
          </Form.Item>
          <Form.Item label={t.pages.notifications.audience} name="audience" rules={[{ required: true, message: t.pages.notifications.audience }]} style={{ marginBottom: 0 }}>
            <Select options={NOTIFICATION_AUDIENCES.map((a) => ({ value: a, label: audienceLabel(a) }))} />
          </Form.Item>
          {(watchedAudience ?? form.audience) === 'HOUSEHOLD' && (
            <Form.Item
              label={t.pages.notifications.targetHousehold}
              name="householdId"
              rules={[{
                validator: (_, value: number) => (value ? Promise.resolve() : Promise.reject(new Error(t.pages.notifications.targetHousehold))),
              }]}
              style={{ marginBottom: 0 }}
            >
              <Select options={[
                { value: 0, label: t.pages.notifications.selectHousehold },
                ...households.map((h) => ({ value: h.id, label: `${h.householdCode} - ${h.apartmentNumber}` })),
              ]} />
            </Form.Item>
          )}
          <Form.Item label={t.pages.notifications.relatedFeeBatch} name="feeBatchId" style={{ marginBottom: 0 }}>
            <Select options={[
              { value: 0, label: t.pages.notifications.none },
              ...feeBatches.map((b) => ({ value: b.id, label: b.name })),
            ]} />
          </Form.Item>
          <Button onClick={() => setPreviewed(true)} htmlType='button'>{t.pages.notifications.previewNotification}</Button>
          <Button htmlType='submit' type='primary'>{t.pages.notifications.sendNotification}</Button>
        </Form>
        {previewed && (
          <Card style={{
            marginBottom: 18
          }}>
            <Typography.Title
              level={2}
              style={{
                marginTop: 0
              }}>{t.pages.notifications.preview}</Typography.Title>
            <Typography.Text type='secondary'>
              {t.pages.notifications.audience}: {audienceLabel(form.audience)}
              {form.audience === 'HOUSEHOLD' && form.householdId ? ` · ${t.pages.notifications.householdWord}: ${householdLabel(form.householdId)}` : ''}
              {form.feeBatchId ? ` · ${t.pages.notifications.feeBatchWord}: ${feeBatchName(form.feeBatchId)}` : ''}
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
        title={t.pages.notifications.retractTitle}
        onOk={() => { const note = retractTarget; setRetractTarget(null); if (note) void onRetract(note); }}
        onCancel={() => setRetractTarget(null)}
        okText={t.pages.notifications.confirmRetract}
        okType="danger"
        cancelText={t.common.cancel}
        destroyOnHidden
      >
        <Typography.Text>
          {t.pages.notifications.retractBody.replace('{title}', retractTarget?.title ?? '')}
        </Typography.Text>
      </Modal>
      {detailPanel}
    </div>
  );
}
