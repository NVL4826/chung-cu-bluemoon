import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { donationCampaignService, donationService, donationTypeService, type DonationCampaignRequest } from '../services/donation.service';
import { errorMessage } from '../services/api';
import type { DonationCampaign, DonationType } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { formatDateDmy } from '../i18n/labels';
import { Alert, Button, Card, Descriptions, Divider, Drawer, Dropdown, Flex, Form, Input, Modal, Typography } from 'antd';
import type { MenuProps } from 'antd';
import { DownOutlined, PlusOutlined } from '@ant-design/icons';

const money = (value: number | null | undefined) => `${Number(value ?? 0).toLocaleString('vi-VN')} ₫`;

export default function DonationCampaignPage() {
  const { t, locale } = useLocale();
  const C = t.pages.donationCampaigns;
  const campaignStatusLabel = (v: string | null | undefined): string => {
    const map: Record<string, string> = {
      OPEN: C.codeOpen, CLOSED: C.codeClosed, DRAFT: C.codeDraft,
      DRAFT_CANCELLED: C.codeDraftCancelled ?? C.codeDraft,
    };
    return v ? (map[v] ?? `${t.common.unknown} (${v})`) : '';
  };
  const [items, setItems] = useState<DonationCampaign[]>([]);
  const [donationTypes, setDonationTypes] = useState<DonationType[]>([]);
  const [registeredUnpaidByCampaign, setRegisteredUnpaidByCampaign] = useState<Record<number, number>>({});
  const [filters, setFilters] = useState({ name: '', donationTypeId: '', status: '', startFrom: '', startTo: '' });
  const [appliedName, setAppliedName] = useState('');
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const [editingStatus, setEditingStatus] = useState<string>('');
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '', description: '', startDate: '', endDate: '', targetAmount: '', donationTypeId: 0,
  });
  const [formErrors, setFormErrors] = useState<{ endDate?: string; targetAmount?: string }>({});
  const [busy, setBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [detail, setDetail] = useState<DonationCampaign | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [pendingLifecycle, setPendingLifecycle] = useState<{
    kind: 'close' | 'cancelDraft'; id: number; name: string;
  } | null>(null);

  const reload = useCallback(async () => {
    if (filters.startFrom && filters.startTo && filters.startTo < filters.startFrom) {
      setRangeError(C.dueRangeInvalid ?? 'Ngày đến không được trước ngày từ.');
      return;
    }
    setRangeError(null);
    setError(null);
    try {
      const params = {
        ...(appliedName.trim() ? { name: appliedName.trim() } : {}),
        ...(filters.donationTypeId ? { donationTypeId: Number(filters.donationTypeId) } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.startFrom ? { startFrom: filters.startFrom } : {}),
        ...(filters.startTo ? { startTo: filters.startTo } : {}),
      };
      const [campaigns, types, donations] = await Promise.all([
        donationCampaignService.listAll(params),
        donationTypeService.listActive(),
        donationService.listAll().catch(() => [] as Awaited<ReturnType<typeof donationService.listAll>>),
      ]);
      setItems(Array.isArray(campaigns) ? campaigns : []);
      setDonationTypes(Array.isArray(types) ? types : []);
      const counts: Record<number, number> = {};
      (Array.isArray(donations) ? donations : [])
        .filter((d) => d.registrationStatus === 'REGISTERED')
        .forEach((d) => { counts[d.donationCampaignId] = (counts[d.donationCampaignId] ?? 0) + 1; });
      setRegisteredUnpaidByCampaign(counts);
      setForm((current) => (current.donationTypeId === 0 && types[0]
        ? { ...current, donationTypeId: types[0].id }
        : current));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [filters, appliedName, C.dueRangeInvalid]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const timer = setTimeout(() => setAppliedName(filters.name), 400);
    return () => clearTimeout(timer);
  }, [filters.name]);

  function attainment(row: DonationCampaign): string {
    if (!row.targetAmount || row.targetAmount <= 0) return '—';
    const pct = ((row.totalDonated ?? 0) / row.targetAmount) * 100;
    const text = pct.toFixed(1);
    return `${locale === 'vi' ? text.replace('.', ',') : text}%`;
  }

  async function save() {
    setError(null);
    setSuccess(null);
    const errors: typeof formErrors = {};
    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      errors.endDate = C.endDateBeforeStart ?? 'Ngày kết thúc không được trước ngày bắt đầu.';
    }
    if (editingStatus === 'OPEN' && form.endDate && editingRowEndDate && form.endDate < editingRowEndDate) {
      errors.endDate = C.endDateExtendHint;
    }
    let targetAmount: number | undefined;
    if (form.targetAmount.trim() !== '') {
      if (!/^\d+$/.test(form.targetAmount.trim()) || Number(form.targetAmount) <= 0) {
        errors.targetAmount = C.targetInvalid ?? 'Mục tiêu phải là số nguyên dương đồng.';
      } else {
        targetAmount = Number(form.targetAmount);
      }
    }
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setBusy(true);
    try {
      const payload: DonationCampaignRequest = {
        name: form.name.trim() ? form.name : undefined as unknown as string,
        description: form.description,
        startDate: form.startDate,
        endDate: form.endDate ? form.endDate : undefined,
        targetAmount,
        donationTypeId: Number(form.donationTypeId),
        version: editingId !== null ? editingVersion : undefined,
      };
      if (editingId === null) {
        await donationCampaignService.create(payload);
        setSuccess(C.createdSuccess);
      } else {
        await donationCampaignService.update(editingId, payload);
        setSuccess(C.updatedSuccess);
      }
      setEditingId(null);
      setEditingVersion(undefined);
      setEditingStatus('');
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const [editingRowEndDate, setEditingRowEndDate] = useState('');

  function openCreate() {
    setEditingId(null);
    setEditingVersion(undefined);
    setEditingStatus('');
    setEditingRowEndDate('');
    setFormErrors({});
    setForm({
      name: '', description: '', startDate: '', endDate: '', targetAmount: '',
      donationTypeId: donationTypes[0]?.id ?? 0,
    });
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setEditingVersion(undefined);
    setEditingStatus('');
    setFormOpen(false);
  }

  function openEdit(row: DonationCampaign) {
    setEditingId(row.id);
    setEditingVersion(row.version);
    setEditingStatus(row.status ?? '');
    setEditingRowEndDate(row.endDate ?? '');
    setFormErrors({});
    setForm({
      name: row.name ?? '', description: row.description ?? '', startDate: row.startDate ?? '',
      endDate: row.endDate ?? '', targetAmount: row.targetAmount != null ? String(Math.round(row.targetAmount)) : '',
      donationTypeId: row.donationTypeId ?? donationTypes[0]?.id ?? 0,
    });
    setFormOpen(true);
  }

  async function runPendingLifecycle() {
    if (!pendingLifecycle) return;
    const { kind, id } = pendingLifecycle;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      if (kind === 'close') {
        await donationCampaignService.close(id);
        setSuccess(C.closed);
      } else {
        await donationCampaignService.cancelDraft(id);
        setSuccess(C.draftCancelled);
      }
      setPendingLifecycle(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function runLifecycle(action: (id: number) => Promise<unknown>, id: number, message: string) {
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      await action(id);
      setSuccess(message);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const isOpenEditing = editingStatus === 'OPEN';

  return (
    <div>
      <PageHeader
        title={t.menu.donationCampaigns}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {C.newCampaign}
          </Button>
        }
      />
      {error && !formOpen && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}
      <Drawer
        title={editingId === null ? C.createTitle : C.editTitle}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType="button">{t.common.cancel}</Button>
            <Button type="primary" loading={busy} disabled={busy} onClick={() => void save()}>{editingId === null ? t.common.create : t.common.saveChanges}</Button>
          </Flex>
        }
      >
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        <Form layout="vertical" onFinish={() => void save()} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Divider>{C.divider}</Divider>
          <Field label={t.common.name}>
            <Input value={form.name} maxLength={100} disabled={isOpenEditing} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label={t.common.description}>
            <Input.TextArea rows={4} value={form.description} maxLength={500} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <Field label={C.startDate}>
            <AppDatePicker value={form.startDate} disabled={isOpenEditing} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
          </Field>
          <Field label={C.endDate} error={formErrors.endDate} help={isOpenEditing ? C.endDateExtendHint : undefined}>
            <AppDatePicker value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} required />
          </Field>
          <Field label={C.targetAmount} error={formErrors.targetAmount}>
            <Input type="number" step="1" min="0" value={form.targetAmount} onChange={(e) => setForm({ ...form, targetAmount: e.target.value })} />
          </Field>
          <Field label={C.donationType}>
            <AppSelect value={form.donationTypeId || undefined} disabled={isOpenEditing} onChange={(e) => setForm({ ...form, donationTypeId: Number(e.target.value) })} required>
              {donationTypes.map((ft) => <option key={ft.id} value={ft.id}>{ft.name}</option>)}
            </AppSelect>
          </Field>
        </Form>
      </Drawer>

      <Drawer
        title={detail ? `${C.detailTitle} — ${detail.name}` : C.detailTitle}
        placement="right"
        size={720}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        destroyOnHidden
      >
        {detail && (
          <>
            <Descriptions bordered column={1} size="small" style={{ marginBottom: 16 }}>
              <Descriptions.Item label={t.common.name}>{detail.name}</Descriptions.Item>
              <Descriptions.Item label={C.donationType}>{detail.donationTypeName ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={t.common.description}>{detail.description ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={C.startDate}>{formatDateDmy(detail.startDate, locale) || '—'}</Descriptions.Item>
              <Descriptions.Item label={C.endDate}>{formatDateDmy(detail.endDate, locale) || '—'}</Descriptions.Item>
              <Descriptions.Item label={C.target}>{detail.targetAmount ? money(detail.targetAmount) : '—'}</Descriptions.Item>
              <Descriptions.Item label={C.donated}>{money(detail.totalDonated ?? 0)}</Descriptions.Item>
              <Descriptions.Item label={C.remaining}>{detail.targetAmount ? money(detail.remainingAmount ?? 0) : '—'}</Descriptions.Item>
              <Descriptions.Item label={C.donations}>{detail.totalDonors ?? 0}</Descriptions.Item>
              <Descriptions.Item label={C.attainmentCol}>{attainment(detail)}</Descriptions.Item>
              <Descriptions.Item label={C.registeredUnpaidCol}>{registeredUnpaidByCampaign[detail.id] ?? 0}</Descriptions.Item>
              <Descriptions.Item label={t.common.status}>
                {detail.closedByTime ? C.timeEnded : campaignStatusLabel(detail.displayStatus ?? detail.status)}
              </Descriptions.Item>
            </Descriptions>
            <Link to="/nv07-statistics"><Button htmlType="button">{t.pages.donations.progressToNv07}</Button></Link>
          </>
        )}
      </Drawer>

      <Card style={{ marginBottom: 18 }}>
        <Flex gap={10} align="flex-end" wrap="wrap">
          <div style={{ minWidth: 180 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{t.common.name}</Typography.Text>
            <Input aria-label={t.common.name} placeholder={t.common.name} value={filters.name} onChange={(e) => setFilters({ ...filters, name: e.target.value })} />
          </div>
          <div style={{ minWidth: 180 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{C.donationType}</Typography.Text>
            <AppSelect aria-label={C.donationType} value={filters.donationTypeId} onChange={(e) => setFilters({ ...filters, donationTypeId: e.target.value })}>
              <option value="">{t.common.all}</option>
              {donationTypes.map((ft) => <option key={ft.id} value={ft.id}>{ft.name}</option>)}
            </AppSelect>
          </div>
          <div style={{ minWidth: 160 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{t.common.status}</Typography.Text>
            <AppSelect aria-label={t.common.status} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">{t.common.all}</option>
              <option value="DRAFT">{C.codeDraft}</option>
              <option value="OPEN">{C.codeOpen}</option>
              <option value="CLOSED">{C.codeClosed}</option>
              <option value="DRAFT_CANCELLED">{C.codeDraftCancelled}</option>
            </AppSelect>
          </div>
          <div style={{ minWidth: 150 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{C.start}</Typography.Text>
            <AppDatePicker value={filters.startFrom} onChange={(e) => setFilters({ ...filters, startFrom: e.target.value })} />
          </div>
          <div style={{ minWidth: 150 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{C.end}</Typography.Text>
            <AppDatePicker value={filters.startTo} onChange={(e) => setFilters({ ...filters, startTo: e.target.value })} />
            {rangeError && <Typography.Text type="danger" style={{ display: 'block', fontSize: 12 }}>{rangeError}</Typography.Text>}
          </div>
        </Flex>
      </Card>
      <Card style={{ marginBottom: 18 }}>
        <ResourceTable
          columns={[
            { key: 'name', label: t.common.name },
            { key: 'donationTypeName', label: C.donationType, render: (r) => r.donationTypeName ?? '' },
            { key: 'startDate', label: C.start, render: (r) => formatDateDmy(r.startDate, locale) },
            { key: 'endDate', label: C.end, render: (r) => formatDateDmy(r.endDate, locale) },
            { key: 'targetAmount', label: C.target, render: (r) => (r.targetAmount ? money(r.targetAmount) : '—') },
            { key: 'totalDonated', label: C.donated, render: (r) => money(r.totalDonated ?? 0) },
            { key: 'attainment', label: C.attainmentCol, render: (r) => attainment(r) },
            { key: 'registeredUnpaid', label: C.registeredUnpaidCol, render: (r) => registeredUnpaidByCampaign[r.id] ?? 0 },
            { key: 'remainingAmount', label: C.remaining, render: (r) => (r.targetAmount ? money(r.remainingAmount ?? 0) : '—') },
            { key: 'totalDonors', label: C.donations, render: (r) => `${r.totalDonors ?? 0}` },
            {
              key: 'status', label: t.common.status,
              render: (r) => (r.closedByTime ? C.timeEnded : campaignStatusLabel(r.displayStatus ?? r.status)),
            },
          ]}
          rows={items}
          extraActions={(row) => {
            const menuItems: MenuProps['items'] = [];
            if (row.status === 'DRAFT') {
              menuItems.push({ key: 'cancel-draft', label: C.cancelDraft, danger: true });
            }
            if (row.status === 'OPEN') {
              menuItems.push({ key: 'close', label: C.closeCampaign, danger: true });
            }
            return (
              <>
                <Button onClick={() => { setDetail(row); setDetailOpen(true); }} htmlType="button" size="small">{t.common.view}</Button>
                {(!row.status || row.status === 'DRAFT' || row.status === 'OPEN') && (
                  <Button onClick={() => openEdit(row)} htmlType="button" size="small" type="primary">
                    {t.common.edit}
                  </Button>
                )}
                {row.status === 'DRAFT' && (
                  <Button
                    onClick={() => void runLifecycle(donationCampaignService.open, row.id, C.opened)}
                    htmlType="button"
                    size="small"
                    type="primary"
                  >
                    {C.openCampaign}
                  </Button>
                )}
                {menuItems.length > 0 && (
                  <Dropdown
                    menu={{
                      items: menuItems,
                      onClick: ({ key }) => {
                        if (key === 'close') setPendingLifecycle({ kind: 'close', id: row.id, name: row.name });
                        else if (key === 'cancel-draft') setPendingLifecycle({ kind: 'cancelDraft', id: row.id, name: row.name });
                      },
                    }}
                    trigger={['click']}
                  >
                    <Button size="small" htmlType="button">{t.common.moreActions} <DownOutlined /></Button>
                  </Dropdown>
                )}
              </>
            );
          }}
        />
      </Card>

      <Modal
        open={pendingLifecycle !== null}
        title={pendingLifecycle?.kind === 'close' ? C.closeTitle : C.cancelDraftTitle}
        onOk={() => void runPendingLifecycle()}
        onCancel={() => setPendingLifecycle(null)}
        confirmLoading={busy}
        okText={pendingLifecycle?.kind === 'close' ? C.confirmClose : C.confirmCancellation}
        okType="danger"
        cancelText={t.common.cancel}
        destroyOnHidden
      >
        <Typography.Text>
          {pendingLifecycle?.name ? `${pendingLifecycle.name} — ` : ''}
          {pendingLifecycle?.kind === 'close' && C.closeBody}
          {pendingLifecycle?.kind === 'cancelDraft' && C.cancelBody}
        </Typography.Text>
      </Modal>
    </div>
  );
}
