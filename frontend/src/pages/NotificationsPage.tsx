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
import { formatPeriod } from '../i18n/labels';
import { Alert, Button, Card, Descriptions, Drawer, Flex, Form, Input, Modal, Tabs, Typography } from 'antd';

function toIso(value: string): string | undefined {
  if (!value) return undefined;
  return value.length === 16 ? `${value}:00` : value;
}

function formatDateTime(value: string | null | undefined): string {
  return value ? value.replace('T', ' ').slice(0, 16) : '—';
}

const EMPTY_ADMIN = { audience: '', active: '', title: '', from: '', to: '' };
const EMPTY_MINE = { title: '', from: '', to: '' };

export default function NotificationsPage() {
  const { t } = useLocale();
  const N = t.pages.notifications;
  const audienceLabel = (v: string): string =>
    (v === 'ALL' ? N.audAll : v === 'HOUSEHOLD' ? N.audHousehold : `${t.common.unknown} (${v})`);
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
  const [checked, setChecked] = useState(false);
  const [sendBusy, setSendBusy] = useState(false);
  const [sendForm] = Form.useForm();
  const watchedAudience = Form.useWatch('audience', sendForm) as NotificationAudience | undefined;
  const [adminFilters, setAdminFilters] = useState(EMPTY_ADMIN);
  const [appliedAdmin, setAppliedAdmin] = useState(EMPTY_ADMIN);
  const [mineFilters, setMineFilters] = useState(EMPTY_MINE);
  const [appliedMine, setAppliedMine] = useState(EMPTY_MINE);
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [retractTarget, setRetractTarget] = useState<NotificationRecord | null>(null);
  const [retractBusy, setRetractBusy] = useState(false);
  const [retractError, setRetractError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('notifications');

  const reloadAdmin = useCallback(async () => {
    setError(null);
    setDetail(null);
    try {
      setItems(await notificationService.listForAdmin({
        ...(appliedAdmin.audience ? { audience: appliedAdmin.audience } : {}),
        ...(appliedAdmin.active !== '' ? { active: appliedAdmin.active === 'true' } : {}),
        ...(appliedAdmin.title.trim() ? { title: appliedAdmin.title.trim() } : {}),
        ...(toIso(appliedAdmin.from) ? { from: toIso(appliedAdmin.from) } : {}),
        ...(toIso(appliedAdmin.to) ? { to: toIso(appliedAdmin.to) } : {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [appliedAdmin]);

  const reloadMine = useCallback(async () => {
    setError(null);
    setDetail(null);
    try {
      setItems(await notificationService.listMine({
        ...(appliedMine.title.trim() ? { title: appliedMine.title.trim() } : {}),
        ...(toIso(appliedMine.from) ? { from: toIso(appliedMine.from) } : {}),
        ...(toIso(appliedMine.to) ? { to: toIso(appliedMine.to) } : {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [appliedMine]);

  useEffect(() => {
    if (adminMode) {
      void reloadAdmin();
    } else {
      void reloadMine();
    }
  }, [adminMode, reloadAdmin, reloadMine]);

  // Danh sách hộ/đợt phục vụ biểu mẫu: nạp một lần theo chế độ, không lặp theo bộ lọc.
  useEffect(() => {
    if (!adminMode) return;
    let cancelled = false;
    householdService.listAll()
      .then((list) => { if (!cancelled) setHouseholds(Array.isArray(list) ? list : []); })
      .catch(() => undefined);
    feeBatchService.list()
      .then((list) => { if (!cancelled) setFeeBatches(Array.isArray(list) ? list : []); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [adminMode]);

  function validateRange(from: string, to: string): boolean {
    if (from && to && to < from) {
      setRangeError(N.rangeInvalidError);
      return false;
    }
    setRangeError(null);
    return true;
  }

  function buildPayload(values: typeof form): SendNotificationRequest {
    return {
      title: values.title.trim(),
      content: values.content.trim(),
      audience: values.audience,
      ...(values.audience === 'HOUSEHOLD' && values.householdId ? { householdId: values.householdId } : {}),
      ...(values.feeBatchId ? { feeBatchId: values.feeBatchId } : {}),
    };
  }

  async function checkSend() {
    setError(null);
    try {
      const values = await sendForm.validateFields();
      const current = {
        title: values.title ?? '', content: values.content ?? '',
        audience: (values.audience ?? 'ALL') as NotificationAudience,
        householdId: Number(values.householdId ?? 0), feeBatchId: Number(values.feeBatchId ?? 0),
      };
      if (current.audience === 'HOUSEHOLD') {
        const household = households.find((h) => h.id === current.householdId);
        if (!household || household.status === 'ENDED') {
          setError(N.targetHousehold);
          return;
        }
      }
      setForm(current);
      setChecked(true);
    } catch {
      setChecked(false);
    }
  }

  async function onSend() {
    setSendBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await notificationService.send(buildPayload(form));
      setSuccess(form.audience === 'HOUSEHOLD' && form.householdId
        ? N.sentToHousehold.replace('{household}', householdLabel(form.householdId))
        : N.sentToAll);
      setChecked(false);
      setForm({ title: '', content: '', audience: 'ALL', householdId: 0, feeBatchId: 0 });
      sendForm.resetFields();
      setActiveTab('notifications');
      await reloadAdmin();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSendBusy(false);
    }
  }

  async function confirmRetract() {
    if (!retractTarget) return;
    setRetractBusy(true);
    setRetractError(null);
    setError(null);
    try {
      await notificationService.retract(retractTarget.id);
      setSuccess(N.retracted);
      setRetractTarget(null);
      await reloadAdmin();
    } catch (err) {
      setRetractError(errorMessage(err));
    } finally {
      setRetractBusy(false);
    }
  }

  async function onView(note: NotificationRecord) {
    setError(null);
    try {
      setDetail(adminMode ? await notificationService.getForAdmin(note.id) : await notificationService.getMine(note.id));
    } catch (err) {
      setDetail(null);
      setError(errorMessage(err));
      if (adminMode) await reloadAdmin();
      else await reloadMine();
    }
  }

  function householdLabel(id: number): string {
    const found = households.find((h) => h.id === id);
    if (!found) return t.pages.complaints.householdUnknown;
    return [
      found.householdCode,
      found.apartmentNumber ?? '',
      found.headName ?? found.ownerName ?? '',
    ].filter(Boolean).join(' · ') || t.pages.complaints.householdUnknown;
  }
  const feeBatchName = (id: number) => {
    const found = feeBatches.find((b) => b.id === id);
    return found ? `${found.name} · ${formatPeriod(found.period)}` : `#${id}`;
  };

  const activeHouseholds = households.filter((h) => h.status !== 'ENDED');
  const referableBatches = feeBatches.filter((b) => b.status === 'ISSUED' || b.status === 'CLOSED');

  const adminColumns = [
    { key: 'title', label: N.notifTitle, render: (r: NotificationRecord) => (<>{r.title}{r.systemGenerated ? <Typography.Text type="secondary"> · {N.systemGeneratedMark}</Typography.Text> : null}</>) },
    { key: 'audience', label: N.audience, render: (r: NotificationRecord) => audienceLabel(r.audience) },
    {
      key: 'householdLabel', label: t.common.household,
      render: (r: NotificationRecord) => r.householdLabel?.trim() ? r.householdLabel : (r.householdId ? householdLabel(r.householdId) : '—'),
    },
    { key: 'sentAt', label: N.sentAt, render: (r: NotificationRecord) => formatDateTime(r.sentAt) },
    { key: 'active', label: N.activeCol, render: (r: NotificationRecord) => (r.active ? N.activeWord : N.retractedWord) },
  ];
  const mineColumns = [
    { key: 'title', label: N.notifTitle },
    { key: 'sentAt', label: N.sentAt, render: (r: NotificationRecord) => formatDateTime(r.sentAt) },
  ];

  const detailDescriptions = detail && (
    <Descriptions bordered column={1} size="small">
      <Descriptions.Item label={N.audience}>{audienceLabel(detail.audience)}</Descriptions.Item>
      {adminMode && detail.householdId != null && (
        <Descriptions.Item label={t.common.household}>
          {detail.householdLabel?.trim() ? detail.householdLabel : householdLabel(detail.householdId)}
        </Descriptions.Item>
      )}
      {detail.feeBatchName && <Descriptions.Item label={N.feeBatchWord}>{detail.feeBatchName}</Descriptions.Item>}
      <Descriptions.Item label={N.sentAt}>{formatDateTime(detail.sentAt)}</Descriptions.Item>
      {adminMode && (
        <>
          <Descriptions.Item label={N.activeCol}>{detail.active ? N.activeWord : N.retractedWord}</Descriptions.Item>
          {detail.systemGenerated && (
            <Descriptions.Item label={N.systemGeneratedMark}>{detail.sourceEvent ?? '—'}</Descriptions.Item>
          )}
          {detail.retractedAt && (
            <Descriptions.Item label={N.retractedAtWord}>
              {formatDateTime(detail.retractedAt)}{detail.retractedBy ? ` · ${detail.retractedBy}` : ''}
            </Descriptions.Item>
          )}
        </>
      )}
      <Descriptions.Item label={N.notifContent}>{detail.content}</Descriptions.Item>
    </Descriptions>
  );

  const detailDrawer = (
    <Drawer
      title={detail?.title ?? ''}
      placement="right"
      size={640}
      open={detail !== null}
      onClose={() => setDetail(null)}
      destroyOnHidden
    >
      {detailDescriptions}
    </Drawer>
  );

  const rangeAlert = rangeError && <Alert type="error" showIcon style={{ marginTop: 12 }} title={rangeError} />;

  if (!adminMode) {
    return (
      <div>
        <PageHeader title={N.myTitle} />
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}
        <Card style={{ marginBottom: 18 }}>
          <Flex gap={12} align="flex-end" wrap="wrap">
            <div style={{ minWidth: 200 }}>
              <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{N.filterTitle}</Typography.Text>
              <Input aria-label={N.filterTitle} value={mineFilters.title} onChange={(e) => setMineFilters({ ...mineFilters, title: e.target.value })} />
            </div>
            <Field label={N.from}>
              <AppDatePicker picker="datetime" value={mineFilters.from} onChange={(e) => setMineFilters({ ...mineFilters, from: e.target.value })} />
            </Field>
            <Field label={N.to}>
              <AppDatePicker picker="datetime" value={mineFilters.to} onChange={(e) => setMineFilters({ ...mineFilters, to: e.target.value })} />
            </Field>
            <Button onClick={() => { if (validateRange(mineFilters.from, mineFilters.to)) setAppliedMine(mineFilters); }} htmlType="button" type="primary">{N.searchMine}</Button>
          </Flex>
          {rangeAlert}
        </Card>
        <Card style={{ marginBottom: 18 }}>
          <ResourceTable
            columns={mineColumns}
            rows={items}
            extraActions={(row) => (
              <Button onClick={() => void onView(row)} htmlType="button" size="small">{N.viewNotification}</Button>
            )}
          />
        </Card>
        {detailDrawer}
      </div>
    );
  }

  return (
    <div>
      <PageHeader title={t.pages.notifications.notificationsTab} />
      {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          {
            key: 'notifications', label: N.notificationsTab,
            children: (
              <>
                <Card style={{ marginBottom: 18 }}>
                  <Flex gap={12} align="flex-end" wrap="wrap">
                    <div style={{ minWidth: 180 }}>
                      <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{N.filterAudience}</Typography.Text>
                      <AppSelect aria-label={N.filterAudience} value={adminFilters.audience} onChange={(e) => setAdminFilters({ ...adminFilters, audience: e.target.value })}>
                        <option value="">{N.allAudiences}</option>
                        {NOTIFICATION_AUDIENCES.map((a) => <option key={a} value={a}>{audienceLabel(a)}</option>)}
                      </AppSelect>
                    </div>
                    <div style={{ minWidth: 180 }}>
                      <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{N.filterActive}</Typography.Text>
                      <AppSelect aria-label={N.filterActive} value={adminFilters.active} onChange={(e) => setAdminFilters({ ...adminFilters, active: e.target.value })}>
                        <option value="">{t.common.all}</option>
                        <option value="true">{N.activeOption}</option>
                        <option value="false">{N.retractedOption}</option>
                      </AppSelect>
                    </div>
                    <div style={{ minWidth: 200 }}>
                      <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{N.filterTitle}</Typography.Text>
                      <Input aria-label={N.filterTitle} value={adminFilters.title} onChange={(e) => setAdminFilters({ ...adminFilters, title: e.target.value })} />
                    </div>
                    <Field label={N.from}>
                      <AppDatePicker picker="datetime" value={adminFilters.from} onChange={(e) => setAdminFilters({ ...adminFilters, from: e.target.value })} />
                    </Field>
                    <Field label={N.to}>
                      <AppDatePicker picker="datetime" value={adminFilters.to} onChange={(e) => setAdminFilters({ ...adminFilters, to: e.target.value })} />
                    </Field>
                    <Button onClick={() => { if (validateRange(adminFilters.from, adminFilters.to)) setAppliedAdmin(adminFilters); }} htmlType="button" type="primary">{N.searchNotifications}</Button>
                  </Flex>
                  {rangeAlert}
                </Card>
                <Card style={{ marginBottom: 18 }}>
                  <ResourceTable
                    columns={adminColumns}
                    rows={items}
                    extraActions={(row) => (
                      <>
                        <Button onClick={() => void onView(row)} htmlType="button" size="small">{N.viewNotification}</Button>
                        {row.active && (
                          <Button onClick={() => { setRetractTarget(row); setRetractError(null); }} htmlType="button" size="small" danger type="text">{N.retractNotification}</Button>
                        )}
                      </>
                    )}
                  />
                </Card>
              </>
            ),
          },
          {
            key: 'send', label: N.sendTab,
            children: (
              <Card style={{ marginBottom: 18 }}>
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
                    setChecked(false);
                  }}
                  style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
                >
                  <Form.Item label={N.notifTitle} name="title" rules={[{ required: true, message: N.notifTitle }]}>
                    <Input maxLength={200} />
                  </Form.Item>
                  <Form.Item label={N.notifContent} name="content" rules={[{ required: true, message: N.notifContent }]}>
                    <Input.TextArea rows={8} maxLength={5000} />
                  </Form.Item>
                  <Form.Item label={N.audience} name="audience" rules={[{ required: true, message: N.audience }]}>
                    <AppSelect>
                      {NOTIFICATION_AUDIENCES.map((a) => <option key={a} value={a}>{audienceLabel(a)}</option>)}
                    </AppSelect>
                  </Form.Item>
                  {(watchedAudience ?? form.audience) === 'HOUSEHOLD' && (
                    <Form.Item
                      label={N.targetHousehold}
                      name="householdId"
                      rules={[{
                        validator: (_, value: number) => (value ? Promise.resolve() : Promise.reject(new Error(N.targetHousehold))),
                      }]}
                    >
                      <AppSelect placeholder={N.selectHousehold}>
                        {activeHouseholds.map((h) => (
                          <option key={h.id} value={h.id}>
                            {[h.householdCode, h.apartmentNumber ?? '', h.headName ?? h.ownerName ?? ''].filter(Boolean).join(' · ')}
                          </option>
                        ))}
                      </AppSelect>
                    </Form.Item>
                  )}
                  <Form.Item label={N.relatedFeeBatch} name="feeBatchId">
                    <AppSelect placeholder={N.none}>
                      {referableBatches.map((b) => (
                        <option key={b.id} value={b.id}>{b.name} · {formatPeriod(b.period)}</option>
                      ))}
                    </AppSelect>
                  </Form.Item>
                </Form>
                {checked ? (
                  <Card style={{ marginTop: 16 }}>
                    <Typography.Title level={3} style={{ marginTop: 0 }}>{N.preview}</Typography.Title>
                    <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
                      {N.audience}: {audienceLabel(form.audience)}
                      {form.audience === 'HOUSEHOLD' && form.householdId ? ` · ${N.householdWord}: ${householdLabel(form.householdId)}` : ''}
                      {form.feeBatchId ? ` · ${N.feeBatchWord}: ${feeBatchName(form.feeBatchId)}` : ''}
                    </Typography.Text>
                    <Typography.Text strong style={{ display: 'block' }}>{form.title}</Typography.Text>
                    <Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>{form.content}</Typography.Paragraph>
                    <Flex gap={8}>
                      <Button type="primary" loading={sendBusy} disabled={sendBusy} onClick={() => void onSend()}>{N.sendNotification}</Button>
                      <Button onClick={() => setChecked(false)} htmlType="button">{t.common.back}</Button>
                    </Flex>
                  </Card>
                ) : (
                  <Flex gap={8} style={{ marginTop: 16 }}>
                    <Button type="primary" onClick={() => void checkSend()}>{N.checkNotification}</Button>
                  </Flex>
                )}
              </Card>
            ),
          },
        ]}
      />

      <Modal
        open={retractTarget !== null}
        title={N.retractTitle}
        onCancel={() => setRetractTarget(null)}
        footer={null}
        destroyOnHidden
      >
        {retractTarget && (
          <>
            {retractError && <Alert type="error" showIcon style={{ marginBottom: 12 }} title={retractError} />}
            <Descriptions bordered column={1} size="small" style={{ marginBottom: 12 }}>
              <Descriptions.Item label={N.notifTitle}>{retractTarget.title}</Descriptions.Item>
              <Descriptions.Item label={N.notifContent}>{retractTarget.content}</Descriptions.Item>
              <Descriptions.Item label={N.audience}>
                {audienceLabel(retractTarget.audience)}
                {retractTarget.householdId ? ` · ${householdLabel(retractTarget.householdId)}` : ''}
              </Descriptions.Item>
              <Descriptions.Item label={N.sentAt}>{formatDateTime(retractTarget.sentAt)}</Descriptions.Item>
            </Descriptions>
            <Typography.Text style={{ display: 'block', marginBottom: 16 }}>
              {N.retractBody.replace('{title}', retractTarget.title)}
            </Typography.Text>
            <Flex gap={8}>
              <Button danger type="primary" loading={retractBusy} disabled={retractBusy} onClick={() => void confirmRetract()}>{N.confirmRetract}</Button>
              <Button onClick={() => setRetractTarget(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </>
        )}
      </Modal>
      {detailDrawer}
    </div>
  );
}
