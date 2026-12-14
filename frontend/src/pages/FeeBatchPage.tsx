import { useCallback, useEffect, useMemo, useState } from 'react';
import { feeBatchService, type CreateFeeBatchRequest, type FeeBatchTypeRequest } from '../services/feeBatch.service';
import { feeTypeService } from '../services/fee.service';
import { householdService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { FeeBatch, FeeBatchPreview, FeeType, Household } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { formatDateDmy, formatPeriod } from '../i18n/labels';
import { Alert, Button, Card, Descriptions, Divider, Drawer, Dropdown, Flex, Form, Input, Modal, Tabs, Typography } from 'antd';
import type { MenuProps } from 'antd';
import { DownOutlined, PlusOutlined } from '@ant-design/icons';

const vnd = (value: number | null | undefined) => `${Number(value ?? 0).toLocaleString('vi-VN')} ₫`;

interface OnBehalfRowForm {
  householdId: number;
  amountVnd: string;
}

interface TypeRowForm {
  feeTypeId: number;
  unitPriceVnd: string;
  motorbikePriceVnd: string;
  carPriceVnd: string;
  onBehalfAmounts: OnBehalfRowForm[];
}

const emptyTypeRow: TypeRowForm = {
  feeTypeId: 0, unitPriceVnd: '', motorbikePriceVnd: '', carPriceVnd: '', onBehalfAmounts: [],
};

type ConfirmKind = 'issue' | 'close' | 'cancelDraft' | 'replace';

const MAX_UNIT_PRICE = 10_000_000;
const MAX_AMOUNT = 100_000_000;

export default function FeeBatchPage() {
  const { t, locale } = useLocale();
  const B = t.pages.feeBatches;
  const batchStatusLabel = (v: string): string => {
    const map: Record<string, string> = {
      DRAFT: B.codeDraft, ISSUED: B.codeIssued,
      CLOSED: B.codeClosed, DRAFT_CANCELLED: B.codeDraftCancelled,
    };
    return map[v] ?? `${t.common.unknown} (${v})`;
  };
  const calcTypeLabel = (v: string | null | undefined): string => {
    const map: Record<string, string> = {
      PER_AREA: t.pages.fees.calcAreaCode, PER_VEHICLE: t.pages.fees.calcVehicleCode,
      COLLECTION_ON_BEHALF: t.pages.fees.calcOnBehalfCode,
    };
    return v ? (map[v] ?? `${t.common.unknown} (${v})`) : '';
  };

  const [batches, setBatches] = useState<FeeBatch[]>([]);
  const [feeTypes, setFeeTypes] = useState<FeeType[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [filters, setFilters] = useState({ status: '', period: '', dueFrom: '', dueTo: '' });
  const [dueRangeError, setDueRangeError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const [initialTypeIds, setInitialTypeIds] = useState<number[]>([]);
  const [preview, setPreview] = useState<FeeBatchPreview | null>(null);
  const [previewBatch, setPreviewBatch] = useState<FeeBatch | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [detail, setDetail] = useState<FeeBatch | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [form, setForm] = useState({ name: '', description: '', period: '', dueDate: '', replacesBatchId: 0 });
  const [typeRows, setTypeRows] = useState<TypeRowForm[]>([emptyTypeRow]);
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [periodError, setPeriodError] = useState<string | null>(null);
  const [pasteTexts, setPasteTexts] = useState<Record<number, string>>({});
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{ kind: ConfirmKind; id: number; name: string } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [removeRowIndex, setRemoveRowIndex] = useState<number | null>(null);

  const reload = useCallback(async () => {
    if (filters.dueFrom && filters.dueTo && filters.dueTo < filters.dueFrom) {
      setDueRangeError(B.dueRangeInvalid);
      return;
    }
    setDueRangeError(null);
    setError(null);
    try {
      const params = {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.period ? { period: filters.period } : {}),
        ...(filters.dueFrom ? { dueFrom: filters.dueFrom } : {}),
        ...(filters.dueTo ? { dueTo: filters.dueTo } : {}),
      };
      const [batchList, types, householdsAll] = await Promise.all([
        feeBatchService.list(params),
        feeTypeService.listAll(),
        householdService.listAll(),
      ]);
      setBatches(Array.isArray(batchList) ? batchList : []);
      setFeeTypes(Array.isArray(types) ? types : []);
      setHouseholds(Array.isArray(householdsAll) ? householdsAll : []);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [filters, B.dueRangeInvalid]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const activeHouseholds = useMemo(
    () => households.filter((h) => h.status !== 'ENDED'),
    [households],
  );
  const replacementCandidates = useMemo(
    () => batches.filter((b) => (b.status === 'ISSUED' || b.status === 'CLOSED')
      && (!form.period || b.period === form.period)),
    [batches, form.period],
  );

  function updateRow(index: number, patch: Partial<TypeRowForm>) {
    setTypeRows((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function initOnBehalfGrid(rowIndex: number) {
    setTypeRows((rows) => rows.map((row, i) => {
      if (i !== rowIndex) return row;
      if (row.onBehalfAmounts.length > 0) return row;
      return {
        ...row,
        onBehalfAmounts: activeHouseholds.map((h) => ({ householdId: h.id, amountVnd: '' })),
      };
    }));
  }

  function setOnBehalfAmount(rowIndex: number, householdId: number, amountVnd: string) {
    setTypeRows((rows) => rows.map((row, i) => (i !== rowIndex ? row : {
      ...row,
      onBehalfAmounts: row.onBehalfAmounts.map((a) => (a.householdId === householdId ? { ...a, amountVnd } : a)),
    })));
  }

  function applyPaste(rowIndex: number) {
    const text = pasteTexts[rowIndex] ?? '';
    const byCode = new Map(activeHouseholds.map((h) => [h.householdCode, h.id]));
    const updates = new Map<number, string>();
    text.split('\n').forEach((line) => {
      const match = /^\s*([^,\s]+)[,\s]+(\d+)\s*$/.exec(line);
      if (match) {
        const id = byCode.get(match[1]);
        if (id) updates.set(id, match[2]);
      }
    });
    if (updates.size === 0) return;
    setTypeRows((rows) => rows.map((row, i) => {
      if (i !== rowIndex) return row;
      const base = row.onBehalfAmounts.length > 0
        ? row.onBehalfAmounts
        : activeHouseholds.map((h) => ({ householdId: h.id, amountVnd: '' }));
      return {
        ...row,
        onBehalfAmounts: base.map((a) => (updates.has(a.householdId) ? { ...a, amountVnd: updates.get(a.householdId) as string } : a)),
      };
    }));
  }

  function toPayload(row: TypeRowForm): FeeBatchTypeRequest | null {
    if (!row.feeTypeId) return null;
    const feeType = feeTypes.find((ft) => ft.id === row.feeTypeId);
    const payload: FeeBatchTypeRequest = { feeTypeId: row.feeTypeId };
    if (feeType?.calculationType === 'PER_AREA' && row.unitPriceVnd.trim() !== '') {
      payload.unitPriceVnd = Number(row.unitPriceVnd);
    }
    if (feeType?.calculationType === 'PER_VEHICLE') {
      if (row.motorbikePriceVnd.trim() !== '') payload.motorbikePriceVnd = Number(row.motorbikePriceVnd);
      if (row.carPriceVnd.trim() !== '') payload.carPriceVnd = Number(row.carPriceVnd);
    }
    if (feeType?.calculationType === 'COLLECTION_ON_BEHALF') {
      payload.onBehalfAmounts = row.onBehalfAmounts
        .filter((a) => a.householdId > 0 && a.amountVnd.trim() !== '')
        .map((a) => ({ householdId: a.householdId, amountVnd: Number(a.amountVnd) }));
    }
    return payload;
  }

  function validateForm(intent: 'draft' | 'issue'): boolean {
    const errors: Record<number, string> = {};
    setPeriodError(form.period ? null : B.period);
    let ok = Boolean(form.period);
    typeRows.forEach((row, index) => {
      if (!row.feeTypeId) {
        errors[index] = B.rowTypeRequired;
        ok = false;
        return;
      }
      const feeType = feeTypes.find((ft) => ft.id === row.feeTypeId);
      const checkPrice = (raw: string, cap: number): boolean => {
        if (raw.trim() === '') return intent !== 'issue';
        const value = Number(raw);
        return Number.isInteger(value) && value > 0 && value <= cap;
      };
      if (feeType?.calculationType === 'PER_AREA') {
        if (row.unitPriceVnd.trim() === '' && intent === 'issue') errors[index] = B.priceRequiredIssue;
        else if (!checkPrice(row.unitPriceVnd, MAX_UNIT_PRICE)) errors[index] = B.priceInvalid;
      }
      if (feeType?.calculationType === 'PER_VEHICLE') {
        const anyFilled = row.motorbikePriceVnd.trim() !== '' || row.carPriceVnd.trim() !== '';
        const pricesValid = checkPrice(row.motorbikePriceVnd, MAX_AMOUNT) && checkPrice(row.carPriceVnd, MAX_AMOUNT);
        if (intent === 'issue' && !anyFilled) errors[index] = B.priceRequiredIssue;
        else if (!pricesValid) errors[index] = B.priceInvalid;
      }
      if (feeType?.calculationType === 'COLLECTION_ON_BEHALF') {
        const invalid = row.onBehalfAmounts.some((a) => {
          if (a.amountVnd.trim() === '') return false;
          const value = Number(a.amountVnd);
          return !Number.isInteger(value) || value <= 0 || value > MAX_AMOUNT;
        });
        if (invalid) errors[index] = B.priceInvalid;
      }
    });
    if (Object.keys(errors).length > 0) ok = false;
    setRowErrors(errors);
    return ok;
  }

  async function save(intent: 'draft' | 'issue') {
    setError(null);
    setSuccess(null);
    if (!validateForm(intent)) return;
    setBusy(true);
    try {
      const payload: CreateFeeBatchRequest = {
        name: form.name ? form.name : undefined,
        description: form.description ? form.description : undefined,
        period: form.period,
        dueDate: form.dueDate ? form.dueDate : undefined,
        types: typeRows.map(toPayload).filter((ft): ft is FeeBatchTypeRequest => ft !== null),
        version: editingId !== null ? editingVersion : undefined,
        replacesBatchId: editingId === null && form.replacesBatchId ? form.replacesBatchId : undefined,
      };
      if (editingId === null) {
        const created = await feeBatchService.createDraft(payload);
        setSuccess(t.pages.feeBatches.draftCreated);
        setEditingId(null);
        setEditingVersion(undefined);
        setForm({ name: '', description: '', period: '', dueDate: '', replacesBatchId: 0 });
        setTypeRows([emptyTypeRow]);
        setPreview(null);
        setFormOpen(false);
        setFilters((current) => ({ ...current, status: 'DRAFT' }));
        try {
          const drafts = await feeBatchService.list({ status: 'DRAFT' });
          setBatches(Array.isArray(drafts) ? drafts : []);
        } catch {
          await reload();
        }
        if (intent === 'issue' && created?.id) {
          await openPreview(created.id, created as FeeBatch);
        }
      } else {
        await feeBatchService.updateDraft(editingId, payload);
        setSuccess(t.pages.feeBatches.draftUpdated);
        setEditingId(null);
        setEditingVersion(undefined);
        setForm({ name: '', description: '', period: '', dueDate: '', replacesBatchId: 0 });
        setTypeRows([emptyTypeRow]);
        setPreview(null);
        setFormOpen(false);
        await reload();
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function resetFormState() {
    setEditingId(null);
    setEditingVersion(undefined);
    setInitialTypeIds([]);
    setForm({ name: '', description: '', period: '', dueDate: '', replacesBatchId: 0 });
    setTypeRows([emptyTypeRow]);
    setRowErrors({});
    setPeriodError(null);
    setPasteTexts({});
  }

  function openCreate() {
    resetFormState();
    setFormOpen(true);
  }

  function closeForm() {
    resetFormState();
    setFormOpen(false);
  }

  async function runConfirmed() {
    if (!pendingConfirm) return;
    const { kind, id } = pendingConfirm;
    setConfirmBusy(true);
    setError(null);
    try {
      if (kind === 'replace') {
        const created = await feeBatchService.replace(id) as FeeBatch;
        setSuccess(B.replaced);
        setPendingConfirm(null);
        setFilters((current) => ({ ...current, status: 'DRAFT' }));
        try {
          const drafts = await feeBatchService.list({ status: 'DRAFT' });
          setBatches(Array.isArray(drafts) ? drafts : []);
        } catch {
          await reload();
        }
        if (created?.id) startEdit(created);
        return;
      }
      if (kind === 'issue') await feeBatchService.issue(id);
      else if (kind === 'close') await feeBatchService.close(id);
      else await feeBatchService.cancelDraft(id);
      setSuccess(kind === 'issue' ? B.issued : kind === 'close' ? B.closed : B.draftCancelled);
      setPreview(null);
      setPreviewOpen(false);
      setPendingConfirm(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setConfirmBusy(false);
    }
  }

  function startEdit(batch: FeeBatch) {
    setEditingId(batch.id);
    setEditingVersion(batch.version);
    setInitialTypeIds((batch.types ?? []).map((ft) => ft.feeTypeId));
    setForm({
      name: batch.name ?? '', description: batch.description ?? '',
      period: batch.period ?? '', dueDate: batch.dueDate ?? '', replacesBatchId: 0,
    });
    const rows = (batch.types ?? []).map((ft) => ({
      feeTypeId: ft.feeTypeId,
      unitPriceVnd: ft.unitPriceVnd != null ? String(ft.unitPriceVnd) : '',
      motorbikePriceVnd: ft.motorbikePriceVnd != null ? String(ft.motorbikePriceVnd) : '',
      carPriceVnd: ft.carPriceVnd != null ? String(ft.carPriceVnd) : '',
      onBehalfAmounts: (ft.onBehalfAmounts ?? []).map((a) => ({
        householdId: a.householdId, amountVnd: String(a.amountVnd),
      })),
    }));
    setTypeRows(rows.length === 0 ? [emptyTypeRow] : rows);
    setRowErrors({});
    setPeriodError(null);
    setFormOpen(true);
  }

  async function openPreview(id: number, known?: FeeBatch) {
    setError(null);
    try {
      const [loaded, batch] = await Promise.all([
        feeBatchService.preview(id),
        known ?? feeBatchService.getById(id).catch(() => batches.find((b) => b.id === id) ?? null),
      ]);
      setPreview(loaded);
      setPreviewBatch(batch);
      setPreviewOpen(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function openDetail(row: FeeBatch) {
    setError(null);
    try {
      setDetail(await feeBatchService.getById(row.id));
      setDetailOpen(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function removeTypeRow(index: number) {
    const row = typeRows[index];
    const hasData = Boolean(row?.feeTypeId || row?.unitPriceVnd || row?.motorbikePriceVnd || row?.carPriceVnd
      || row?.onBehalfAmounts.some((a) => a.amountVnd.trim() !== ''));
    if (hasData) {
      setRemoveRowIndex(index);
      return;
    }
    setTypeRows((rows) => rows.filter((_, i) => i !== index));
  }

  const previewTitle = previewBatch
    ? `${B.issuePreview} — ${previewBatch.name ?? `#${previewBatch.id}`} · ${formatPeriod(previewBatch.period)}`
    : B.issuePreview;
  const hasConflicts = (preview?.conflicts.length ?? 0) > 0;

  return (
    <div>
      <PageHeader
        title={t.menu.feeBatches}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {B.newBatch}
          </Button>
        }
      />
      {error && !formOpen && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}

      <Drawer
        title={editingId === null ? B.createTitle : B.editTitle}
        placement="right"
        size={720}
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between" wrap="wrap" gap={8}>
            <Button onClick={closeForm} htmlType="button">{t.common.cancel}</Button>
            <Flex gap={8}>
              <Button loading={busy} disabled={busy} onClick={() => void save('draft')}>
                {editingId === null ? B.saveDraft : t.common.saveChanges}
              </Button>
              {editingId === null && (
                <Button type="primary" loading={busy} disabled={busy} onClick={() => void save('issue')}>
                  {B.saveAndIssue}
                </Button>
              )}
            </Flex>
          </Flex>
        }
      >
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        <Form layout="vertical" onFinish={() => void save('draft')}>
          <Divider>{B.feeBatchDivider}</Divider>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, alignItems: 'end' }}>
            <Field label={t.common.name}>
              <Input value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label={t.common.description}>
              <Input value={form.description} maxLength={500} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
            <Field label={B.period} error={periodError ?? undefined}>
              <AppDatePicker picker="month" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} required />
            </Field>
            <Field label={B.dueDate}>
              <AppDatePicker value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </Field>
            {editingId === null && (
              <Field label={B.replacesBatchLabel}>
                <AppSelect
                  value={form.replacesBatchId || undefined}
                  placeholder={B.replacesBatchLabel}
                  onChange={(e) => setForm({ ...form, replacesBatchId: Number(e.target.value) })}
                >
                  {replacementCandidates.map((b) => (
                    <option key={b.id} value={b.id}>{b.name ?? `#${b.id}`} · {formatPeriod(b.period)}</option>
                  ))}
                </AppSelect>
              </Field>
            )}
          </div>

          <Divider>{B.feeTypesDivider}</Divider>
          {typeRows.map((row, rowIndex) => {
            const feeType = feeTypes.find((ft) => ft.id === row.feeTypeId);
            const options = feeTypes.filter(
              (ft) => (editingId === null ? ft.active : (ft.active || ft.id === row.feeTypeId))
                && (ft.id === row.feeTypeId || !typeRows.some((r, i) => i !== rowIndex && r.feeTypeId === ft.id)),
            );
            return (
              <div key={rowIndex} style={{ border: '1px solid var(--ant-color-border-secondary, #d9d9d9)', borderRadius: 8, padding: 12, marginBottom: 12 }}>
                <Flex justify="space-between" align="flex-start">
                  <Typography.Text strong>{B.feeType}</Typography.Text>
                  <Button
                    onClick={() => removeTypeRow(rowIndex)}
                    htmlType="button"
                    size="small"
                    type="text"
                    danger
                  >
                    {B.removeFeeType}
                  </Button>
                </Flex>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, alignItems: 'end' }}>
                  <Field label={B.feeType} error={rowErrors[rowIndex]}>
                    <AppSelect
                      value={row.feeTypeId || undefined}
                      placeholder={B.selectFeeType}
                      onChange={(e) => {
                        const feeTypeId = Number(e.target.value);
                        updateRow(rowIndex, { feeTypeId });
                        const chosen = feeTypes.find((ft) => ft.id === feeTypeId);
                        if (chosen?.calculationType === 'COLLECTION_ON_BEHALF') {
                          setTimeout(() => initOnBehalfGrid(rowIndex), 0);
                        }
                      }}
                      required
                    >
                      {options.map((ft) => (
                        <option key={ft.id} value={ft.id}>{ft.name}{ft.active ? '' : B.stoppedSuffix}</option>
                      ))}
                    </AppSelect>
                  </Field>
                  {feeType && !feeType.active && editingId !== null && initialTypeIds.includes(feeType.id) && (
                    <Typography.Text type="secondary">{B.stoppedKeptHint}</Typography.Text>
                  )}
                  {feeType?.calculationType === 'PER_AREA' && (
                    <Field label={B.unitPrice} help={B.unitPriceHint}>
                      <Input type="number" min="0" max={String(MAX_UNIT_PRICE)} step="1" value={row.unitPriceVnd}
                        onChange={(e) => updateRow(rowIndex, { unitPriceVnd: e.target.value })} />
                    </Field>
                  )}
                  {feeType?.calculationType === 'PER_VEHICLE' && (
                    <>
                      <Field label={B.motorbikePrice} help={B.vehiclePriceHint}>
                        <Input type="number" min="0" max={String(MAX_AMOUNT)} step="1" value={row.motorbikePriceVnd}
                          onChange={(e) => updateRow(rowIndex, { motorbikePriceVnd: e.target.value })} />
                      </Field>
                      <Field label={B.carPrice} help={B.amountHint}>
                        <Input type="number" min="0" max={String(MAX_AMOUNT)} step="1" value={row.carPriceVnd}
                          onChange={(e) => updateRow(rowIndex, { carPriceVnd: e.target.value })} />
                      </Field>
                    </>
                  )}
                </div>
                {feeType?.calculationType === 'COLLECTION_ON_BEHALF' && (
                  <div style={{ marginTop: 12 }}>
                    <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
                      {B.onBehalfGridHint} {B.amountHint}
                    </Typography.Text>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                      {(row.onBehalfAmounts.length > 0 ? row.onBehalfAmounts : activeHouseholds.map((h) => ({ householdId: h.id, amountVnd: '' }))).map((amount) => {
                        const household = households.find((h) => h.id === amount.householdId);
                        return (
                          <Flex key={amount.householdId} gap={8} align="center">
                            <Typography.Text style={{ minWidth: 120 }}>
                              {household ? `${household.householdCode}${household.apartmentNumber ? ` (${household.apartmentNumber})` : ''}` : `#${amount.householdId}`}
                            </Typography.Text>
                            <Input
                              aria-label={`${B.amountVnd} — ${household?.householdCode ?? amount.householdId}`}
                              type="number" min="0" max={String(MAX_AMOUNT)} step="1" value={amount.amountVnd}
                              onChange={(e) => setOnBehalfAmount(rowIndex, amount.householdId, e.target.value)}
                            />
                          </Flex>
                        );
                      })}
                    </div>
                    <div style={{ marginTop: 12 }}>
                      <Input.TextArea
                        aria-label={B.pasteHint}
                        placeholder={B.pasteHint}
                        value={pasteTexts[rowIndex] ?? ''}
                        onChange={(e) => setPasteTexts((current) => ({ ...current, [rowIndex]: e.target.value }))}
                        rows={3}
                      />
                      <Button size="small" htmlType="button" style={{ marginTop: 8 }} onClick={() => applyPaste(rowIndex)}>
                        {B.pasteApply}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          <Button
            onClick={() => setTypeRows((rows) => [...rows, emptyTypeRow])}
            htmlType="button"
          >
            {B.addFeeType}
          </Button>
        </Form>
      </Drawer>

      <Modal
        open={removeRowIndex !== null}
        title={B.removeFeeType}
        onCancel={() => setRemoveRowIndex(null)}
        onOk={() => {
          if (removeRowIndex !== null) {
            setTypeRows((rows) => rows.filter((_, i) => i !== removeRowIndex));
          }
          setRemoveRowIndex(null);
        }}
        okText={B.removeFeeType}
        okType="danger"
        cancelText={t.common.cancel}
        destroyOnHidden
      >
        <Typography.Text>{B.removeFeeType}?</Typography.Text>
      </Modal>

      <Card style={{ marginBottom: 18 }}>
        <Flex gap={10} align="flex-end" wrap="wrap">
          <div style={{ minWidth: 180 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{t.common.status}</Typography.Text>
            <AppSelect aria-label={t.common.status} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">{B.allStatuses}</option>
              <option value="DRAFT">{B.statusDraft}</option>
              <option value="ISSUED">{B.statusIssued}</option>
              <option value="CLOSED">{B.statusClosed}</option>
              <option value="DRAFT_CANCELLED">{B.statusDraftCancelled}</option>
            </AppSelect>
          </div>
          <div style={{ minWidth: 160 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{B.period}</Typography.Text>
            <AppDatePicker picker="month" value={filters.period} onChange={(e) => setFilters({ ...filters, period: e.target.value })} />
          </div>
          <div style={{ minWidth: 160 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{B.dueFrom}</Typography.Text>
            <AppDatePicker value={filters.dueFrom} onChange={(e) => setFilters({ ...filters, dueFrom: e.target.value })} />
          </div>
          <div style={{ minWidth: 160 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{B.dueTo}</Typography.Text>
            <AppDatePicker value={filters.dueTo} onChange={(e) => setFilters({ ...filters, dueTo: e.target.value })} />
            {dueRangeError && <Typography.Text type="danger" style={{ display: 'block', fontSize: 12 }}>{dueRangeError}</Typography.Text>}
          </div>
        </Flex>
        <ResourceTable
          columns={[
            { key: 'name', label: t.common.name },
            { key: 'period', label: B.period, render: (r) => formatPeriod(r.period) },
            { key: 'dueDate', label: B.dueDate, render: (r) => formatDateDmy(r.dueDate, locale) },
            { key: 'status', label: t.common.status, render: (r) => batchStatusLabel(r.status) },
            {
              key: 'totalAmount', label: B.total,
              render: (r) => (r.totalsAvailable ? vnd(r.totalAmount ?? 0) : B.notIssuedYet),
            },
            {
              key: 'replacesBatchName', label: B.replacement,
              render: (r) => (r.replacesBatchName
                ? B.replaces.replace('{name}', r.replacesBatchName)
                : r.replacedByBatchName ? B.replacedBy.replace('{name}', r.replacedByBatchName) : ''),
            },
          ]}
          rows={batches}
          extraActions={(row) => {
            const menuItems: MenuProps['items'] = [];
            if (row.status === 'DRAFT') {
              menuItems.push({ key: 'cancel-draft', label: B.cancelDraft, danger: true });
            }
            if (row.status === 'ISSUED' || row.status === 'CLOSED') {
              menuItems.push({ key: 'replace', label: B.replaceAction });
            }
            return (
              <>
                {row.status === 'DRAFT' && (
                  <Button onClick={() => startEdit(row)} htmlType="button" size="small">{t.common.edit}</Button>
                )}
                {row.status === 'DRAFT' && (
                  <Button onClick={() => void openPreview(row.id, row)} htmlType="button" size="small" type="primary">{B.previewIssue}</Button>
                )}
                {row.status === 'ISSUED' && (
                  <Button onClick={() => void openDetail(row)} htmlType="button" size="small">{t.common.view}</Button>
                )}
                {row.status === 'ISSUED' && (
                  <Button
                    onClick={() => setPendingConfirm({ kind: 'close', id: row.id, name: row.name ?? '' })}
                    htmlType="button"
                    size="small"
                  >
                    {B.close}
                  </Button>
                )}
                {row.status === 'CLOSED' && (
                  <Button onClick={() => void openDetail(row)} htmlType="button" size="small">{t.common.view}</Button>
                )}
                {row.status === 'DRAFT_CANCELLED' && (
                  <Button onClick={() => void openDetail(row)} htmlType="button" size="small">{t.common.view}</Button>
                )}
                {menuItems.length > 0 && (
                  <Dropdown
                    menu={{
                      items: menuItems,
                      onClick: ({ key }) => {
                        if (key === 'cancel-draft') setPendingConfirm({ kind: 'cancelDraft', id: row.id, name: row.name ?? '' });
                        else if (key === 'replace') setPendingConfirm({ kind: 'replace', id: row.id, name: row.name ?? '' });
                      },
                    }}
                    trigger={['click']}
                  >
                    <Button size="small" htmlType="button">
                      {t.common.moreActions} <DownOutlined />
                    </Button>
                  </Dropdown>
                )}
              </>
            );
          }}
        />
      </Card>

      <Drawer
        title={detail ? `${B.detailTitle} — ${detail.name ?? `#${detail.id}`}` : B.detailTitle}
        placement="right"
        size={760}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        destroyOnHidden
      >
        {detail && (
          <>
            <Descriptions column={2} size="small" bordered style={{ marginBottom: 16 }}>
              <Descriptions.Item label={t.common.name}>{detail.name ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={B.period}>{formatPeriod(detail.period)}</Descriptions.Item>
              <Descriptions.Item label={t.common.description}>{detail.description ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={B.dueDate}>{formatDateDmy(detail.dueDate, locale) || '—'}</Descriptions.Item>
              <Descriptions.Item label={t.common.status}>{batchStatusLabel(detail.status)}</Descriptions.Item>
              <Descriptions.Item label={B.householdsCount}>{detail.householdCount ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={B.replacement}>
                {detail.replacesBatchName ? B.replaces.replace('{name}', detail.replacesBatchName)
                  : detail.replacedByBatchName ? B.replacedBy.replace('{name}', detail.replacedByBatchName) : '—'}
              </Descriptions.Item>
              <Descriptions.Item label={B.total}>
                {detail.totalsAvailable ? vnd(detail.totalAmount ?? 0) : B.notIssuedYet}
              </Descriptions.Item>
              {detail.totalsAvailable && (
                <>
                  <Descriptions.Item label={t.pages.fees.paid}>{vnd(detail.paidAmount ?? 0)}</Descriptions.Item>
                  <Descriptions.Item label={t.pages.fees.remaining}>{vnd(detail.unpaidAmount ?? 0)}</Descriptions.Item>
                </>
              )}
            </Descriptions>
            <Typography.Title level={4}>{B.feeTypesDivider}</Typography.Title>
            <ResourceTable
              columns={[
                { key: 'feeTypeName', label: B.feeType, render: (r) => r.feeTypeName ?? `#${r.feeTypeId}` },
                { key: 'calculationType', label: t.pages.fees.expectedCalculation, render: (r) => calcTypeLabel(r.calculationType) },
                {
                  key: 'config', label: B.basis,
                  render: (r) => {
                    if (r.calculationType === 'PER_AREA') return r.unitPriceVnd != null ? `${vnd(r.unitPriceVnd)}/m²/kỳ` : '—';
                    if (r.calculationType === 'PER_VEHICLE') {
                      const parts: string[] = [];
                      if (r.motorbikePriceVnd != null) parts.push(`${t.pages.feeBatches.motorbikePrice}: ${vnd(r.motorbikePriceVnd)}`);
                      if (r.carPriceVnd != null) parts.push(`${t.pages.feeBatches.carPrice}: ${vnd(r.carPriceVnd)}`);
                      return parts.join(' · ') || '—';
                    }
                    const amounts = r.onBehalfAmounts ?? [];
                    return amounts.length === 0 ? t.pages.feeBatches.onBehalfGridHint
                      : amounts.map((a) => `${households.find((h) => h.id === a.householdId)?.householdCode ?? `#${a.householdId}`}: ${vnd(a.amountVnd)}`).join('; ');
                  },
                },
              ]}
              rows={detail.types ?? []}
            />
          </>
        )}
      </Drawer>

      <Drawer
        title={previewTitle}
        placement="right"
        size={900}
        open={previewOpen && preview !== null}
        onClose={() => setPreviewOpen(false)}
        destroyOnHidden
        footer={preview ? (
          <Flex justify="space-between" align="center" wrap="wrap" gap={8}>
            <Typography.Text>{B.total}: {vnd(preview.totalAmountVnd)} · {B.householdsCount}: {preview.householdCount}</Typography.Text>
            <Flex gap={8} align="center">
              {hasConflicts && <Typography.Text type="danger">{B.issueBlockedConflicts}</Typography.Text>}
              <Button
                disabled={hasConflicts}
                onClick={() => setPendingConfirm({ kind: 'issue', id: preview.feeBatchId, name: previewBatch?.name ?? '' })}
                htmlType="button"
                type="primary"
              >
                {B.issueThisBatch}
              </Button>
            </Flex>
          </Flex>
        ) : null}
      >
        {preview && (
          <>
            {hasConflicts && (
              <Alert
                type="error"
                showIcon
                style={{ marginBottom: 14 }}
                title={preview.conflicts.map((conflict) => <p key={conflict}>{conflict}</p>)}
              />
            )}
            <Tabs
              items={[
                {
                  key: 'items', label: `${B.feeItemsToGenerate} (${preview.rows.length})`,
                  children: (
                    <ResourceTable
                      columns={[
                        { key: 'householdCode', label: t.common.household },
                        { key: 'apartmentNumber', label: t.common.apartment },
                        { key: 'feeTypeName', label: B.feeType },
                        { key: 'amountVnd', label: t.common.amount, render: (r) => vnd(r.amountVnd) },
                        { key: 'basis', label: B.basis },
                      ]}
                      rows={preview.rows}
                    />
                  ),
                },
                {
                  key: 'skipped', label: `${B.skipped} (${preview.skipped.length})`,
                  children: (
                    <ResourceTable
                      columns={[
                        { key: 'householdCode', label: t.common.household },
                        { key: 'apartmentNumber', label: t.common.apartment },
                        { key: 'feeTypeName', label: B.feeType },
                        { key: 'reason', label: B.reason },
                      ]}
                      rows={preview.skipped}
                    />
                  ),
                },
              ]}
            />
            {hasConflicts && <Typography.Text type="danger">{B.issueBlockedConflicts}</Typography.Text>}
          </>
        )}
      </Drawer>

      <Modal
        open={pendingConfirm !== null}
        title={
          pendingConfirm?.kind === 'issue' ? B.issueTitle
          : pendingConfirm?.kind === 'close' ? B.closeTitle
          : pendingConfirm?.kind === 'replace' ? B.replaceAction
          : B.cancelDraftTitle
        }
        onOk={() => void runConfirmed()}
        onCancel={() => setPendingConfirm(null)}
        confirmLoading={confirmBusy}
        okText={
          pendingConfirm?.kind === 'issue' ? B.confirmIssue
          : pendingConfirm?.kind === 'close' ? B.confirmClose
          : pendingConfirm?.kind === 'replace' ? B.replaceAction
          : B.confirmCancellation
        }
        okType={pendingConfirm?.kind === 'cancelDraft' ? 'danger' : 'primary'}
        okButtonProps={{ disabled: confirmBusy }}
        cancelText={t.common.cancel}
        destroyOnHidden
      >
        <Typography.Text>
          {pendingConfirm?.name ? `${pendingConfirm.name} — ` : ''}
          {pendingConfirm?.kind === 'issue' && (B.issueBodyFull ? `${B.issueBody} ${B.issueBodyFull}` : B.issueBody)}
          {pendingConfirm?.kind === 'close' && B.closeBody}
          {pendingConfirm?.kind === 'cancelDraft' && B.cancelBody}
          {pendingConfirm?.kind === 'replace' && B.replaceBody}
        </Typography.Text>
        {error && pendingConfirm && <Alert type="error" showIcon style={{ marginTop: 12 }} title={error} />}
      </Modal>
    </div>
  );
}
