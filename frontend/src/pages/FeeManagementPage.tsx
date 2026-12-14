import { useCallback, useEffect, useMemo, useState } from 'react';
import { feeCollectionService, feeTypeService, type FeeTypeRequest } from '../services/fee.service';
import { feeBatchService } from '../services/feeBatch.service';
import { errorMessage } from '../services/api';
import type { FeeBatch, FeeBatchHouseholdBrief, FeeBatchHouseholdCollectionsView, FeeCalculationType, FeeType, FeeTypeDetail } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { formatDateDmy, formatPeriod } from '../i18n/labels';
import { Alert, Button, Card, Descriptions, Divider, Drawer, Flex, Form, Input, Modal, Table, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

const money = (value: number | null | undefined): string =>
  `${Number(value ?? 0).toLocaleString('vi-VN')} ₫`;

export default function FeeManagementPage() {
  const { t, locale } = useLocale();
  const F = t.pages.fees;
  const calcTypeLabel = (v: string): string => {
    const map: Record<string, string> = {
      PER_AREA: F.calcAreaCode, PER_VEHICLE: F.calcVehicleCode,
      COLLECTION_ON_BEHALF: F.calcOnBehalfCode,
    };
    return map[v] ?? `${t.common.unknown} (${v})`;
  };
  const batchStatusLabel = (v: string | null | undefined): string => {
    const map: Record<string, string> = {
      DRAFT: t.pages.feeBatches.codeDraft, ISSUED: t.pages.feeBatches.codeIssued,
      CLOSED: t.pages.feeBatches.codeClosed, DRAFT_CANCELLED: t.pages.feeBatches.codeDraftCancelled,
    };
    return v ? (map[v] ?? `${t.common.unknown} (${v})`) : '';
  };

  const [feeTypes, setFeeTypes] = useState<FeeType[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingTypeId, setEditingTypeId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const [usedInBatchCount, setUsedInBatchCount] = useState<number>(0);
  const emptyTypeForm: FeeTypeRequest = { name: '', description: '', calculationType: 'PER_AREA' };
  const [typeForm, setTypeForm] = useState<FeeTypeRequest>(emptyTypeForm);
  const [nameError, setNameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [stopTarget, setStopTarget] = useState<FeeType | null>(null);
  const [stopBusy, setStopBusy] = useState(false);
  const [detail, setDetail] = useState<FeeTypeDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [statsMonth, setStatsMonth] = useState('');
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [statsBusy, setStatsBusy] = useState(false);

  // UC026: bộ lọc tên / cách tính / trạng thái áp dụng (client trên danh mục đã tải, sắp tên tăng dần).
  const [typeFilters, setTypeFilters] = useState({ name: '', calculationType: '', active: '' });

  // UC035: tra cứu khoản thu theo đợt + hộ.
  const [batches, setBatches] = useState<FeeBatch[]>([]);
  const [lookupBatchId, setLookupBatchId] = useState(0);
  const [lookupHouseholds, setLookupHouseholds] = useState<FeeBatchHouseholdBrief[]>([]);
  const [lookupHouseholdId, setLookupHouseholdId] = useState(0);
  const [lookupFeeTypeId, setLookupFeeTypeId] = useState(0);
  const [lookupView, setLookupView] = useState<FeeBatchHouseholdCollectionsView | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [feeTypesAll, batchesAll] = await Promise.all([
        feeTypeService.listAll(),
        feeBatchService.list(),
      ]);
      setFeeTypes(Array.isArray(feeTypesAll) ? feeTypesAll : []);
      setBatches((Array.isArray(batchesAll) ? batchesAll : []).filter((b) => b.status === 'ISSUED' || b.status === 'CLOSED'));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const visibleFeeTypes = useMemo(() => {
    const kw = typeFilters.name.trim().toLowerCase();
    return feeTypes
      .filter((ft) => !kw || ft.name.toLowerCase().includes(kw))
      .filter((ft) => !typeFilters.calculationType || ft.calculationType === typeFilters.calculationType)
      .filter((ft) => typeFilters.active === '' || ft.active === (typeFilters.active === 'true'))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi')
        || Number(b.active ?? false) - Number(a.active ?? false)
        || String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')));
  }, [feeTypes, typeFilters]);

  async function openEdit(row: FeeType) {
    setEditingTypeId(row.id);
    setEditingVersion(row.version);
    setTypeForm({ name: row.name, description: row.description ?? '', calculationType: row.calculationType });
    setNameError(null);
    setUsedInBatchCount(0);
    setFormOpen(true);
    try {
      const loaded = await feeTypeService.getDetail(row.id);
      const used = (loaded.batches ?? []).filter((b) => b.status !== 'DRAFT_CANCELLED').length;
      setUsedInBatchCount(used);
    } catch {
      setUsedInBatchCount(0);
    }
  }

  async function openDetail(row: FeeType) {
    setError(null);
    try {
      setDetail(await feeTypeService.getDetail(row.id));
      setDetailOpen(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function saveType() {
    setError(null);
    setSuccess(null);
    if (!typeForm.name.trim()) {
      setNameError(F.enterName);
      return;
    }
    setNameError(null);
    setBusy(true);
    try {
      if (editingTypeId === null) {
        await feeTypeService.create(typeForm);
        setSuccess(F.createdSuccess);
      } else {
        await feeTypeService.update(editingTypeId, { ...typeForm, version: editingVersion });
        setSuccess(F.updatedSuccess);
      }
      setEditingTypeId(null);
      setEditingVersion(undefined);
      setTypeForm(emptyTypeForm);
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function confirmStop() {
    if (!stopTarget) return;
    setStopBusy(true);
    setError(null);
    try {
      await feeTypeService.stopApplying(stopTarget.id);
      setSuccess(F.stoppedSuccess);
      setStopTarget(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setStopBusy(false);
    }
  }

  async function loadLookupHouseholds(batchId: number) {
    setLookupHouseholdId(0);
    setLookupView(null);
    setLookupError(null);
    if (!batchId) {
      setLookupHouseholds([]);
      return;
    }
    try {
      setLookupHouseholds(await feeCollectionService.listHouseholdsInBatch(batchId));
    } catch (err) {
      setLookupError(errorMessage(err));
    }
  }

  async function loadLookupView() {
    if (!lookupBatchId || !lookupHouseholdId) return;
    setLookupError(null);
    try {
      setLookupView(await feeCollectionService.listByBatchHousehold(
        lookupBatchId, lookupHouseholdId, lookupFeeTypeId || undefined));
    } catch (err) {
      setLookupView(null);
      setLookupError(errorMessage(err));
    }
  }

  const calcLocked = editingTypeId !== null && usedInBatchCount > 0;

  return (
    <div>
      <PageHeader
        title={t.menu.fees}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingTypeId(null); setEditingVersion(undefined); setTypeForm(emptyTypeForm); setNameError(null); setUsedInBatchCount(0); setFormOpen(true); }}>
            {F.newFeeType}
          </Button>
        }
      />
      {error && !formOpen && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}

      <Drawer
        title={editingTypeId === null ? F.newFeeType : F.editFeeType}
        placement="right"
        open={formOpen}
        onClose={() => { setEditingTypeId(null); setEditingVersion(undefined); setTypeForm(emptyTypeForm); setFormOpen(false); }}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={() => { setEditingTypeId(null); setEditingVersion(undefined); setTypeForm(emptyTypeForm); setFormOpen(false); }} htmlType="button">{t.common.cancel}</Button>
            <Button type="primary" loading={busy} disabled={busy} onClick={() => void saveType()}>{editingTypeId === null ? F.createFeeType : t.common.saveChanges}</Button>
          </Flex>
        }
      >
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        <Form layout="vertical" onFinish={() => void saveType()} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Divider>{F.feeTypeDivider}</Divider>
          <Field label={t.common.name} error={nameError ?? undefined}>
            <Input value={typeForm.name} maxLength={100} onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })} required />
          </Field>
          <Field label={F.descriptionOptional}>
            <Input value={typeForm.description ?? ''} maxLength={500} onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })} />
          </Field>
          <Field label={F.expectedCalculation} help={calcLocked ? F.calcLockedUsed : undefined}>
            <AppSelect
              value={typeForm.calculationType}
              disabled={calcLocked}
              onChange={(e) => setTypeForm({ ...typeForm, calculationType: e.target.value as FeeCalculationType })}
              required
            >
              <option value="PER_AREA">{F.calcPerArea}</option>
              <option value="PER_VEHICLE">{F.calcPerVehicle}</option>
              <option value="COLLECTION_ON_BEHALF">{F.calcOnBehalf}</option>
            </AppSelect>
          </Field>
          {editingTypeId !== null && usedInBatchCount > 0 && (
            <Typography.Text type="secondary">{F.usedInBatches.replace('{count}', String(usedInBatchCount))}</Typography.Text>
          )}
        </Form>
      </Drawer>

      <Drawer
        title={detail ? `${F.detailTitle} — ${detail.feeType.name}` : F.detailTitle}
        placement="right"
        size={720}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        destroyOnHidden
      >
        {detail && (
          <>
            <Descriptions column={1} size="small" bordered style={{ marginBottom: 16 }}>
              <Descriptions.Item label={t.common.name}>{detail.feeType.name}</Descriptions.Item>
              <Descriptions.Item label={t.common.description}>{detail.feeType.description ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={F.expectedCalculation}>{calcTypeLabel(detail.feeType.calculationType)}</Descriptions.Item>
              <Descriptions.Item label={F.applying}>{detail.feeType.active ? F.statusActiveWord : F.statusStoppedWord}</Descriptions.Item>
              <Descriptions.Item label={F.createdAtWord}>{detail.feeType.createdAt ? formatDateDmy(detail.feeType.createdAt, locale) : '—'}</Descriptions.Item>
              <Descriptions.Item label={F.updatedAtWord}>{detail.feeType.updatedAt ? formatDateDmy(detail.feeType.updatedAt, locale) : (detail.feeType.createdAt ? formatDateDmy(detail.feeType.createdAt, locale) : '—')}</Descriptions.Item>
            </Descriptions>
            <Typography.Title level={4}>{F.batchesUsedTitle}</Typography.Title>
            {(detail.batches ?? []).length === 0 ? (
              <Typography.Text type="secondary">{F.noBatchesUsed}</Typography.Text>
            ) : (
              <Table
                size="small"
                pagination={false}
                dataSource={detail.batches}
                rowKey={(b) => b.id}
                columns={[
                  { title: t.pages.feeBatches.period, key: 'period', render: (_: unknown, b) => formatPeriod(b.period) },
                  { title: t.common.status, key: 'status', render: (_: unknown, b) => batchStatusLabel(b.status) },
                  { title: t.pages.feeBatches.dueDate, key: 'dueDate', render: (_: unknown, b) => formatDateDmy(b.dueDate, locale) },
                ]}
              />
            )}
          </>
        )}
      </Drawer>

      <Card style={{ marginBottom: 18 }}>
        <Typography.Title level={2} style={{ marginTop: 0 }}>{F.feeTypes}</Typography.Title>
        <Flex gap={10} align="flex-end" wrap="wrap" style={{ marginBottom: 12 }}>
          <div style={{ minWidth: 180 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{t.common.name}</Typography.Text>
            <Input aria-label={t.common.name} placeholder={t.common.name} value={typeFilters.name} onChange={(e) => setTypeFilters({ ...typeFilters, name: e.target.value })} />
          </div>
          <div style={{ minWidth: 200 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{F.expectedCalculation}</Typography.Text>
            <AppSelect aria-label={F.expectedCalculation} value={typeFilters.calculationType} onChange={(e) => setTypeFilters({ ...typeFilters, calculationType: e.target.value })}>
              <option value="">{t.common.all}</option>
              <option value="PER_AREA">{F.calcPerArea}</option>
              <option value="PER_VEHICLE">{F.calcPerVehicle}</option>
              <option value="COLLECTION_ON_BEHALF">{F.calcOnBehalf}</option>
            </AppSelect>
          </div>
          <div style={{ minWidth: 160 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{F.applying}</Typography.Text>
            <AppSelect aria-label={F.applying} value={typeFilters.active} onChange={(e) => setTypeFilters({ ...typeFilters, active: e.target.value })}>
              <option value="">{F.filterActiveAll}</option>
              <option value="true">{F.filterActiveYes}</option>
              <option value="false">{F.filterActiveNo}</option>
            </AppSelect>
          </div>
        </Flex>
        <ResourceTable
          columns={[
            { key: 'name', label: t.common.name },
            { key: 'description', label: t.common.description, render: (r) => r.description ?? '' },
            { key: 'calculationType', label: F.expectedCalculation, render: (r) => calcTypeLabel(r.calculationType) },
            { key: 'active', label: F.applying, render: (r) => (r.active ? F.statusActiveWord : F.statusStoppedWord) },
          ]}
          rows={visibleFeeTypes}
          onEdit={(row) => void openEdit(row)}
          extraActions={(row) => (
            <>
              <Button onClick={() => void openDetail(row)} htmlType="button" size="small">{t.common.view}</Button>
              {row.active ? (
                <Button onClick={() => setStopTarget(row)} htmlType="button" size="small" danger type="text">
                  {F.stopApplying}
                </Button>
              ) : null}
            </>
          )}
        />
      </Card>

      <Card style={{ marginBottom: 18 }}>
        <Typography.Title level={2} style={{ marginTop: 0 }}>{F.lookupTitle}</Typography.Title>
        <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>{F.collectionsHint}</Typography.Text>
        {lookupError && <Alert type="error" showIcon style={{ marginBottom: 12 }} title={lookupError} />}
        <Flex gap={10} align="flex-end" wrap="wrap">
          <div style={{ minWidth: 220 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{F.selectBatch}</Typography.Text>
            <AppSelect
              aria-label={F.selectBatch}
              placeholder={F.selectBatch}
              value={lookupBatchId || undefined}
              onChange={(e) => { const id = Number(e.target.value); setLookupBatchId(id); void loadLookupHouseholds(id); }}
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>{b.name ?? `#${b.id}`} · {formatPeriod(b.period)} · {batchStatusLabel(b.status)}</option>
              ))}
            </AppSelect>
          </div>
          <div style={{ minWidth: 240 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{F.selectHouseholdInBatch}</Typography.Text>
            <AppSelect
              aria-label={F.selectHouseholdInBatch}
              placeholder={F.selectHouseholdInBatch}
              value={lookupHouseholdId || undefined}
              disabled={!lookupBatchId}
              onChange={(e) => setLookupHouseholdId(Number(e.target.value))}
            >
              {lookupHouseholds.map((h) => (
                <option key={h.householdId} value={h.householdId}>
                  {h.snapshotApartmentNumber ?? `#${h.householdId}`} · {h.snapshotHeadName ?? ''}
                </option>
              ))}
            </AppSelect>
          </div>
          <div style={{ minWidth: 200 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{F.feeType}</Typography.Text>
            <AppSelect aria-label={F.feeType} value={lookupFeeTypeId} onChange={(e) => setLookupFeeTypeId(Number(e.target.value))}>
              <option value={0}>{t.common.all}</option>
              {feeTypes.map((ft) => <option key={ft.id} value={ft.id}>{ft.name}</option>)}
            </AppSelect>
          </div>
          <Button type="primary" disabled={!lookupBatchId || !lookupHouseholdId} onClick={() => void loadLookupView()} htmlType="button">
            {t.common.search}
          </Button>
        </Flex>
        {lookupView && (
          <div style={{ marginTop: 16 }}>
            <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>
              {t.common.household}: {lookupView.snapshotApartmentNumber ?? '—'} · {lookupView.snapshotHeadName ?? '—'} · {F.totalDueInBatch}: {money(lookupView.totalDueInBatchVnd)}
            </Typography.Text>
            <ResourceTable
              columns={[
                { key: 'feeTypeName', label: F.feeType, render: (r) => r.feeTypeName ?? '' },
                { key: 'amount', label: t.common.amount, render: (r) => money(r.amount) },
                { key: 'basisDescription', label: F.basis, render: (r) => r.basisDescription ?? '—' },
                { key: 'dueDate', label: t.pages.feeBatches.dueDate, render: (r) => formatDateDmy(r.dueDate, locale) || '—' },
                {
                  key: 'status', label: t.common.status,
                  render: (r) => (r.replaced || r.voided ? F.replacedWord : r.isPaid ? F.paidWord : F.unpaidWord),
                },
              ]}
              rows={lookupView.items}
            />
          </div>
        )}
      </Card>

      <Card style={{ marginBottom: 18 }}>
        <Typography.Title level={2} style={{ marginTop: 0 }}>{F.statisticsMonth}</Typography.Title>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', marginTop: 16 }}>
          <Field label={F.statisticsMonth}>
            <AppDatePicker picker="month" value={statsMonth} onChange={(e) => { setStatsMonth(e.target.value); setStats(null); }} />
          </Field>
          <Button
            disabled={!statsMonth || statsBusy}
            loading={statsBusy}
            onClick={() => {
              setStatsBusy(true);
              feeCollectionService.statistics(statsMonth).then(setStats)
                .catch((err) => setError(errorMessage(err)))
                .finally(() => setStatsBusy(false));
            }}
            htmlType="button"
          >
            {F.showStatistics}
          </Button>
        </div>
        {stats && (
          <Typography.Text>
            {F.expected}: {money(stats.expectedAmount)} · {F.collected}: {money(stats.collectedAmount)} · {F.remaining}: {money(stats.remainingAmount)} · {F.rate}: {Number((stats.collectionRate ?? 0).toFixed(1))}%
          </Typography.Text>
        )}
      </Card>

      <Modal
        open={stopTarget !== null}
        title={F.stopTitle}
        onCancel={() => setStopTarget(null)}
        footer={null}
        destroyOnHidden
      >
        <Typography.Text style={{ display: 'block', marginBottom: 16 }}>
          {stopTarget ? F.stopBody.replace('{name}', stopTarget.name) : F.stopTitle}
        </Typography.Text>
        <Flex gap={8}>
          <Button danger type="primary" loading={stopBusy} disabled={stopBusy} onClick={() => void confirmStop()}>{F.confirmStop}</Button>
          <Button onClick={() => setStopTarget(null)} htmlType="button">{t.common.cancel}</Button>
        </Flex>
      </Modal>
    </div>
  );
}
