import { useCallback, useEffect, useState } from 'react';
import { donationTypeService, type DonationTypeDetail } from '../services/donation.service';
import { errorMessage } from '../services/api';
import type { DonationType } from '../types/domain';
import AppSelect from '../components/AppSelect';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { formatDateDmy } from '../i18n/labels';
import { Alert, Button, Card, Descriptions, Drawer, Flex, Form, Input, Modal, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

export default function DonationTypePage() {
  const { t, locale } = useLocale();
  const DT = t.pages.donationTypes;
  const [items, setItems] = useState<DonationType[]>([]);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const [detail, setDetail] = useState<DonationTypeDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [stopTarget, setStopTarget] = useState<DonationType | null>(null);
  const [stopBusy, setStopBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [antdForm] = Form.useForm<{ name: string; description?: string }>();

  const campaignStatusLabel = (v: string | null | undefined): string => {
    const C = t.pages.donationCampaigns;
    const map: Record<string, string> = {
      OPEN: C.codeOpen, CLOSED: C.codeClosed, DRAFT: C.codeDraft, DRAFT_CANCELLED: C.codeDraftCancelled ?? C.codeDraft,
    };
    return v ? (map[v] ?? `${t.common.unknown} (${v})`) : '';
  };

  const reload = useCallback(async () => {
    setError(null);
    try {
      setItems(await donationTypeService.list({
        ...(appliedKeyword.trim() ? { keyword: appliedKeyword.trim() } : {}),
        ...(activeFilter !== '' ? { active: activeFilter === 'true' } : {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [appliedKeyword, activeFilter]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const timer = setTimeout(() => setAppliedKeyword(keyword), 400);
    return () => clearTimeout(timer);
  }, [keyword]);

  async function onFinish(values: { name: string; description?: string }) {
    setError(null);
    setSuccess(null);
    try {
      const payload = {
        name: values.name,
        description: values.description ? values.description : undefined,
        version: editingId !== null ? editingVersion : undefined,
      };
      if (editingId === null) {
        await donationTypeService.create(payload);
        setSuccess(DT.created);
      } else {
        await donationTypeService.update(editingId, payload);
        setSuccess(DT.updatedMsg);
      }
      setEditingId(null);
      setEditingVersion(undefined);
      antdForm.resetFields();
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function confirmStop() {
    if (!stopTarget) return;
    setStopBusy(true);
    setError(null);
    try {
      await donationTypeService.stopApplying(stopTarget.id);
      setSuccess(DT.stopped);
      setStopTarget(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setStopBusy(false);
    }
  }

  async function onDetail(id: number) {
    setError(null);
    try {
      setDetail(await donationTypeService.getDetail(id));
      setDetailOpen(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function openCreate() {
    setEditingId(null);
    setEditingVersion(undefined);
    antdForm.resetFields();
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setEditingVersion(undefined);
    antdForm.resetFields();
    setFormOpen(false);
  }

  return (
    <div>
      <PageHeader
        title={t.menu.donationTypes}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {DT.newType}
          </Button>
        }
      />
      {error && !formOpen && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}

      <Card style={{ marginBottom: 18 }}>
        <Flex gap={10} align="flex-end" wrap="wrap">
          <div style={{ minWidth: 200 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{DT.searchKeyword}</Typography.Text>
            <Input aria-label={DT.searchKeyword} placeholder={DT.searchKeyword} value={keyword} onChange={(e) => setKeyword(e.target.value)} />
          </div>
          <div style={{ minWidth: 180 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{DT.applying}</Typography.Text>
            <AppSelect aria-label={DT.applying} value={activeFilter} onChange={(e) => setActiveFilter(e.target.value)}>
              <option value="">{DT.filterAll}</option>
              <option value="true">{DT.filterActive}</option>
              <option value="false">{DT.filterStopped}</option>
            </AppSelect>
          </div>
        </Flex>
      </Card>

      <Card style={{ marginBottom: 18 }}>
        <ResourceTable
          columns={[
            { key: 'name', label: t.common.name },
            { key: 'description', label: t.common.description, render: (r) => r.description ?? '' },
            { key: 'active', label: DT.applying, render: (r) => (r.active ? t.pages.fees.statusActiveWord : t.pages.fees.statusStoppedWord) },
            { key: 'updatedAt', label: DT.updated, render: (r) => formatDateDmy(r.updatedAt, locale) },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setEditingVersion(row.version);
            antdForm.setFieldsValue({ name: row.name, description: row.description ?? '' });
            setFormOpen(true);
          }}
          extraActions={(row) => (
            <>
              <Button onClick={() => void onDetail(row.id)} htmlType="button" size="small">{DT.details}</Button>
              {row.active ? (
                <Button onClick={() => setStopTarget(row)} htmlType="button" size="small" danger type="text">
                  {DT.stopApplying}
                </Button>
              ) : null}
            </>
          )}
        />
      </Card>

      <Drawer
        title={editingId === null ? DT.createTitle : DT.editTitle}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType="button">{t.common.cancel}</Button>
            <Button type="primary" onClick={() => antdForm.submit()}>{editingId === null ? t.common.create : t.common.saveChanges}</Button>
          </Flex>
        }
      >
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        <Form form={antdForm} layout="vertical" onFinish={(v) => void onFinish(v)}>
          <Form.Item label={t.common.name} name="name" rules={[{ required: true, message: t.common.name }]}>
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item label={t.common.description} name="description">
            <Input.TextArea rows={4} maxLength={500} />
          </Form.Item>
        </Form>
      </Drawer>

      <Drawer
        title={detail ? DT.detailTitle.replace('{name}', detail.donationType.name) : DT.detailTitle.replace('{name}', '')}
        placement="right"
        size={720}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        destroyOnHidden
      >
        {detail && (
          <>
            <Descriptions bordered column={1} size="small" style={{ marginBottom: 16 }}>
              <Descriptions.Item label={t.common.name}>{detail.donationType.name}</Descriptions.Item>
              <Descriptions.Item label={t.common.description}>{detail.donationType.description ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={DT.applying}>
                {detail.donationType.active ? t.pages.fees.statusActiveWord : t.pages.fees.statusStoppedWord}
              </Descriptions.Item>
              <Descriptions.Item label={DT.createdAtWord}>{formatDateDmy(detail.donationType.createdAt, locale) || '—'}</Descriptions.Item>
              <Descriptions.Item label={DT.updated}>{formatDateDmy(detail.donationType.updatedAt, locale) || '—'}</Descriptions.Item>
            </Descriptions>
            <Typography.Title level={4}>{DT.campaign}</Typography.Title>
            <ResourceTable
              pagination={false}
              columns={[
                { key: 'name', label: DT.campaign },
                { key: 'startDate', label: DT.start, render: (r) => formatDateDmy(r.startDate, locale) },
                { key: 'endDate', label: DT.end, render: (r) => formatDateDmy(r.endDate, locale) },
                { key: 'status', label: t.common.status, render: (r) => campaignStatusLabel(r.status) },
              ]}
              rows={detail.campaigns}
            />
          </>
        )}
      </Drawer>

      <Modal
        open={stopTarget !== null}
        title={DT.stopTitle}
        onCancel={() => setStopTarget(null)}
        footer={null}
        destroyOnHidden
      >
        <Typography.Text style={{ display: 'block', marginBottom: 16 }}>
          {stopTarget ? DT.stopBody.replace('{name}', stopTarget.name) : DT.stopTitle}
        </Typography.Text>
        <Flex gap={8}>
          <Button danger type="primary" loading={stopBusy} disabled={stopBusy} onClick={() => void confirmStop()}>{DT.stopConfirm}</Button>
          <Button onClick={() => setStopTarget(null)} htmlType="button">{t.common.cancel}</Button>
        </Flex>
      </Modal>
    </div>
  );
}
