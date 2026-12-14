import { useCallback, useEffect, useState } from 'react';
import { donationCampaignService, donationTypeService, type DonationCampaignRequest } from '../services/donation.service';
import { errorMessage } from '../services/api';
import type { DonationCampaign, DonationType } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Divider, Drawer, Dropdown, Flex, Form, Input, Modal, Typography, Checkbox } from 'antd';
import type { MenuProps } from 'antd';
import { DownOutlined, PlusOutlined } from '@ant-design/icons';

export default function DonationCampaignPage() {
  const { t } = useLocale();
  const campaignStatusLabel = (v: string | null | undefined): string => {
    const map: Record<string, string> = {
      OPEN: t.pages.donationCampaigns.codeOpen, CLOSED: t.pages.donationCampaigns.codeClosed,
      DRAFT: t.pages.donationCampaigns.codeDraft,
    };
    return v ? (map[v] ?? v) : '';
  };
  const [items, setItems] = useState<DonationCampaign[]>([]);
  const [donationTypes, setDonationTypes] = useState<DonationType[]>([]);
  const [onlyActive, setOnlyActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState<DonationCampaignRequest>({
    name: '', description: '', startDate: '', endDate: '', targetAmount: 0, donationTypeId: 0,
  });
  const [formOpen, setFormOpen] = useState(false);
  const [pendingLifecycle, setPendingLifecycle] = useState<{
    kind: 'close' | 'cancelDraft' | 'delete'; id: number; name: string;
  } | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [campaigns, types] = await Promise.all([
        onlyActive ? donationCampaignService.listActive() : donationCampaignService.listAll(),
        donationTypeService.listActive(),
      ]);
      setItems(campaigns);
      setDonationTypes(types);
      setForm((current) => (current.donationTypeId === 0 && types[0]
        ? { ...current, donationTypeId: types[0].id }
        : current));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [onlyActive]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function save() {
    setError(null);
    try {
      const payload: DonationCampaignRequest = {
        ...form,
        donationTypeId: Number(form.donationTypeId),
        endDate: form.endDate ? form.endDate : undefined,
        targetAmount: form.targetAmount ? Number(form.targetAmount) : undefined,
        version: editingId !== null ? editingVersion : undefined,
      };
      if (editingId === null) {
        await donationCampaignService.create(payload);
      } else {
        await donationCampaignService.update(editingId, payload);
      }
      setEditingId(null);
      setEditingVersion(undefined);
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function openCreate() {
    setEditingId(null);
    setEditingVersion(undefined);
    setForm((current) => ({
      name: '', description: '', startDate: '', endDate: '', targetAmount: 0,
      donationTypeId: current.donationTypeId || donationTypes[0]?.id || 0,
    }));
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setEditingVersion(undefined);
    setFormOpen(false);
  }

  async function runPendingLifecycle() {
    if (!pendingLifecycle) return;
    const { kind, id } = pendingLifecycle;
    setPendingLifecycle(null);
    setError(null);
    setSuccess(null);
    try {
      if (kind === 'close') {
        await donationCampaignService.close(id);
        setSuccess(t.pages.donationCampaigns.closed);
      } else if (kind === 'cancelDraft') {
        await donationCampaignService.cancelDraft(id);
        setSuccess(t.pages.donationCampaigns.draftCancelled);
      } else {
        await donationCampaignService.remove(id);
      }
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function runLifecycle(action: (id: number) => Promise<unknown>, id: number, message: string) {
    setError(null);
    setSuccess(null);
    try {
      await action(id);
      setSuccess(message);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <PageHeader
        title={t.menu.donationCampaigns}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {t.pages.donationCampaigns.newCampaign}
          </Button>
        }
      />
      {error && !formOpen && <Alert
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
      <Drawer
        title={editingId === null ? t.pages.donationCampaigns.createTitle : t.pages.donationCampaigns.editTitle}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType='button'>{t.common.cancel}</Button>
            <Button type='primary' onClick={() => void save()}>{editingId === null ? t.common.create : t.common.saveChanges}</Button>
          </Flex>
        }
      >
        {error && <Alert
          type='error'
          showIcon
          style={{
            marginBottom: 14
          }}
          title={error}></Alert>}
        <Form layout="vertical" onFinish={() => void save()} style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 16
        }}>
          <Divider>{t.pages.donationCampaigns.divider}</Divider>
          <Field label={t.common.name}>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field label={t.common.description}>
            <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
          </Field>
          <Field label={t.pages.donationCampaigns.startDate}>
            <AppDatePicker value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
          </Field>
          <Field label={t.pages.donationCampaigns.endDate}>
            <AppDatePicker value={form.endDate ?? ''} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </Field>
          <Field label={t.pages.donationCampaigns.targetAmount}>
            <Input type="number" step="0.01" min="0" value={form.targetAmount} onChange={(e) => setForm({ ...form, targetAmount: Number(e.target.value) })} />
          </Field>
          <Field label={t.pages.donationCampaigns.donationType}>
            <AppSelect value={form.donationTypeId} onChange={(e) => setForm({ ...form, donationTypeId: Number(e.target.value) })} required>
              {donationTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </AppSelect>
          </Field>
        </Form>
      </Drawer>
      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          marginBottom: 12,
          flexWrap: 'wrap'
        }}>
          <Checkbox checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)}>Active only
                      </Checkbox>
        </div>
      </Card>
      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          columns={[
            { key: 'name', label: t.common.name },
            { key: 'donationTypeName', label: t.pages.donationCampaigns.donationType, render: (r) => r.donationTypeName ?? '' },
            { key: 'startDate', label: t.pages.donationCampaigns.start },
            { key: 'endDate', label: t.pages.donationCampaigns.end },
            { key: 'targetAmount', label: t.pages.donationCampaigns.target },
            { key: 'totalDonated', label: t.pages.donationCampaigns.donated },
            { key: 'remainingAmount', label: t.pages.donationCampaigns.remaining },
            { key: 'totalDonors', label: t.pages.donationCampaigns.donations },
            { key: 'isActive', label: t.pages.donationCampaigns.active, render: (r) => (r.isActive ? t.common.yes : t.common.no) },
            {
              key: 'status', label: t.common.status,
              render: (r) => (r.closedByTime ? t.pages.donationCampaigns.timeEnded : campaignStatusLabel(r.displayStatus ?? r.status)),
            },
          ]}
          rows={items}
          extraActions={(row) => {
            const menuItems: MenuProps['items'] = [];
            if (row.status === 'DRAFT') {
              menuItems.push({ key: 'cancel-draft', label: t.pages.donationCampaigns.cancelDraft, danger: true });
            }
            if (row.status === 'OPEN') {
              menuItems.push({ key: 'close', label: t.pages.donationCampaigns.closeCampaign, danger: true });
            }
            menuItems.push({ key: 'delete', label: t.common.delete, danger: true });
            return (
              <>
                {(!row.status || row.status === 'DRAFT' || row.status === 'OPEN') && (
                  <Button
                    onClick={() => {
                      setEditingId(row.id);
                      setEditingVersion(row.version);
                      setForm({
                        name: row.name, description: row.description, startDate: row.startDate,
                        endDate: row.endDate ?? '', targetAmount: row.targetAmount ?? 0,
                        donationTypeId: row.donationTypeId ?? donationTypes[0]?.id ?? 0,
                      });
                      setFormOpen(true);
                    }}
                    htmlType='button'
                    size='small'
                    type='primary'>
                    Edit
                  </Button>
                )}
                {row.status === 'DRAFT' && (
                  <Button
                    onClick={() => void runLifecycle(donationCampaignService.open, row.id, t.pages.donationCampaigns.opened)}
                    htmlType='button'
                    size='small'
                    type='primary'>{t.pages.donationCampaigns.openCampaign}</Button>
                )}
                <Dropdown
                  menu={{
                    items: menuItems,
                    onClick: ({ key }) => {
                      if (key === 'close') setPendingLifecycle({ kind: 'close', id: row.id, name: row.name });
                      else if (key === 'cancel-draft') setPendingLifecycle({ kind: 'cancelDraft', id: row.id, name: row.name });
                      else if (key === 'delete') setPendingLifecycle({ kind: 'delete', id: row.id, name: row.name });
                    },
                  }}
                  trigger={['click']}
                >
                  <Button size='small' htmlType='button'>{t.common.moreActions} <DownOutlined /></Button>
                </Dropdown>
              </>
            );
          }}
        />
      </Card>

      <Modal
        open={pendingLifecycle !== null}
        title={pendingLifecycle?.kind === 'close' ? t.pages.donationCampaigns.closeTitle : pendingLifecycle?.kind === 'cancelDraft' ? t.pages.donationCampaigns.cancelDraftTitle : t.pages.donationCampaigns.deleteTitle}
        onOk={() => void runPendingLifecycle()}
        onCancel={() => setPendingLifecycle(null)}
        okText={pendingLifecycle?.kind === 'close' ? t.pages.donationCampaigns.confirmClose : pendingLifecycle?.kind === 'cancelDraft' ? t.pages.donationCampaigns.confirmCancellation : t.pages.donationCampaigns.confirmDelete}
        okType="danger"
        cancelText={t.common.cancel}
        destroyOnHidden
      >
        <Typography.Text>
          {pendingLifecycle?.name ? `${pendingLifecycle.name} — ` : ''}
          {pendingLifecycle?.kind === 'close' && t.pages.donationCampaigns.closeBody}
          {pendingLifecycle?.kind === 'cancelDraft' && t.pages.donationCampaigns.cancelBody}
          {pendingLifecycle?.kind === 'delete' && t.pages.donationCampaigns.deleteBody}
        </Typography.Text>
      </Modal>
    </div>
  );
}
