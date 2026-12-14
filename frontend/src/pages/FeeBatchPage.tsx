import { useCallback, useEffect, useState } from 'react';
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
import { Alert, Button, Card, Divider, Drawer, Dropdown, Flex, Form, Input, Modal, Tabs, Typography } from 'antd';
import type { MenuProps } from 'antd';
import { DownOutlined, PlusOutlined } from '@ant-design/icons';
const vnd = (value: number) => `${value.toLocaleString('vi-VN')} ₫`;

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

type ConfirmKind = 'issue' | 'close' | 'cancelDraft';

export default function FeeBatchPage() {
  const { t } = useLocale();
  const batchStatusLabel = (v: string): string => {
    const map: Record<string, string> = {
      DRAFT: t.pages.feeBatches.codeDraft, ISSUED: t.pages.feeBatches.codeIssued,
      CLOSED: t.pages.feeBatches.codeClosed, DRAFT_CANCELLED: t.pages.feeBatches.codeDraftCancelled,
    };
    return map[v] ?? v;
  };
  const [batches, setBatches] = useState<FeeBatch[]>([]);
  const [feeTypes, setFeeTypes] = useState<FeeType[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const [preview, setPreview] = useState<FeeBatchPreview | null>(null);
  const [form, setForm] = useState({ name: '', description: '', period: '', dueDate: '' });
  const [typeRows, setTypeRows] = useState<TypeRowForm[]>([emptyTypeRow]);
  const [formOpen, setFormOpen] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{ kind: ConfirmKind; id: number; name: string } | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [batches, types, households] = await Promise.all([
        feeBatchService.list(statusFilter ? { status: statusFilter } : undefined),
        feeTypeService.listAll(),
        householdService.listAll(),
      ]);
      setBatches(batches);
      setFeeTypes(types);
      setHouseholds(households);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [statusFilter]);

  useEffect(() => {
    void reload();
  }, [reload]);

  function updateRow(index: number, patch: Partial<TypeRowForm>) {
    setTypeRows((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function updateOnBehalf(rowIndex: number, amountIndex: number, patch: Partial<OnBehalfRowForm>) {
    setTypeRows((rows) => rows.map((row, i) => (i !== rowIndex ? row : {
      ...row,
      onBehalfAmounts: row.onBehalfAmounts.map((amount, j) => (j === amountIndex ? { ...amount, ...patch } : amount)),
    })));
  }

  function toPayload(row: TypeRowForm): FeeBatchTypeRequest | null {
    if (!row.feeTypeId) return null;
    const feeType = feeTypes.find((t) => t.id === row.feeTypeId);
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

  async function save() {
    setError(null);
    setSuccess(null);
    try {
      const payload: CreateFeeBatchRequest = {
        name: form.name ? form.name : undefined,
        description: form.description ? form.description : undefined,
        period: form.period,
        dueDate: form.dueDate ? form.dueDate : undefined,
        types: typeRows.map(toPayload).filter((t): t is FeeBatchTypeRequest => t !== null),
        version: editingId !== null ? editingVersion : undefined,
      };
      if (editingId === null) {
        await feeBatchService.createDraft(payload);
        setSuccess(t.pages.feeBatches.draftCreated);
      } else {
        await feeBatchService.updateDraft(editingId, payload);
        setSuccess(t.pages.feeBatches.draftUpdated);
      }
      setEditingId(null);
      setEditingVersion(undefined);
      setForm({ name: '', description: '', period: '', dueDate: '' });
      setTypeRows([emptyTypeRow]);
      setPreview(null);
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function resetFormState() {
    setEditingId(null);
    setEditingVersion(undefined);
    setForm({ name: '', description: '', period: '', dueDate: '' });
    setTypeRows([emptyTypeRow]);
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
    setPendingConfirm(null);
    if (kind === 'issue') await runAction(feeBatchService.issue, id, t.pages.feeBatches.issued);
    else if (kind === 'close') await runAction(feeBatchService.close, id, t.pages.feeBatches.closed);
    else await runAction(feeBatchService.cancelDraft, id, t.pages.feeBatches.draftCancelled);
  }

  function startEdit(batch: FeeBatch) {
    setEditingId(batch.id);
    setEditingVersion(batch.version);
    setForm({
      name: batch.name ?? '', description: batch.description ?? '',
      period: batch.period ?? '', dueDate: batch.dueDate ?? '',
    });
    setTypeRows((batch.types ?? []).map((t) => ({
      feeTypeId: t.feeTypeId,
      unitPriceVnd: t.unitPriceVnd != null ? String(t.unitPriceVnd) : '',
      motorbikePriceVnd: t.motorbikePriceVnd != null ? String(t.motorbikePriceVnd) : '',
      carPriceVnd: t.carPriceVnd != null ? String(t.carPriceVnd) : '',
      onBehalfAmounts: (t.onBehalfAmounts ?? []).map((a) => ({
        householdId: a.householdId, amountVnd: String(a.amountVnd),
      })),
    })));
    if ((batch.types ?? []).length === 0) setTypeRows([emptyTypeRow]);
    setFormOpen(true);
  }

  async function runAction(action: (id: number) => Promise<unknown>, id: number, message: string) {
    setError(null);
    setSuccess(null);
    try {
      await action(id);
      setSuccess(message);
      setPreview(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function loadPreview(id: number) {
    setError(null);
    try {
      setPreview(await feeBatchService.preview(id));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <PageHeader
        title={t.menu.feeBatches}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {t.pages.feeBatches.newBatch}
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
        title={editingId === null ? t.pages.feeBatches.createTitle : t.pages.feeBatches.editTitle}
        placement="right"
        size={720}
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType='button'>{t.common.cancel}</Button>
            <Button type='primary' onClick={() => void save()}>{editingId === null ? t.pages.feeBatches.createBatch : t.common.saveChanges}</Button>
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
        <Form layout="vertical" onFinish={() => void save()}>
          <Divider>{t.pages.feeBatches.feeBatchDivider}</Divider>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label={t.common.name}>
              <Input value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label={t.common.description}>
              <Input value={form.description} maxLength={500} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
            <Field label={t.pages.feeBatches.period}>
              <AppDatePicker picker="month" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} required />
            </Field>
            <Field label={t.pages.feeBatches.dueDate}>
              <AppDatePicker value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </Field>
          </div>

          <Divider>{t.pages.feeBatches.feeTypesDivider}</Divider>
          {typeRows.map((row, rowIndex) => {
            const feeType = feeTypes.find((t) => t.id === row.feeTypeId);
            const options = feeTypes.filter(
              (t) => t.id === row.feeTypeId || !typeRows.some((r, i) => i !== rowIndex && r.feeTypeId === t.id),
            );
            return (
              <Card key={rowIndex} style={{
                marginBottom: 18
              }}>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                  gap: 12,
                  alignItems: 'end'
                }}>
                  <Field label={t.pages.feeBatches.feeType}>
                    <AppSelect
                      value={row.feeTypeId || undefined}
                      placeholder={t.pages.feeBatches.selectFeeType}
                      onChange={(e) => updateRow(rowIndex, { feeTypeId: Number(e.target.value) })}
                      required
                    >
                      {options.map((ft) => (
                        <option key={ft.id} value={ft.id}>{ft.name}{ft.active ? '' : t.pages.feeBatches.stoppedSuffix}</option>
                      ))}
                    </AppSelect>
                  </Field>
                  {feeType?.calculationType === 'PER_AREA' && (
                    <Field label={t.pages.feeBatches.unitPrice}>
                      <Input type="number" min="0" step="1" value={row.unitPriceVnd}
                        onChange={(e) => updateRow(rowIndex, { unitPriceVnd: e.target.value })} />
                    </Field>
                  )}
                  {feeType?.calculationType === 'PER_VEHICLE' && (
                    <>
                      <Field label={t.pages.feeBatches.motorbikePrice}>
                        <Input type="number" min="0" step="1" value={row.motorbikePriceVnd}
                          onChange={(e) => updateRow(rowIndex, { motorbikePriceVnd: e.target.value })} />
                      </Field>
                      <Field label={t.pages.feeBatches.carPrice}>
                        <Input type="number" min="0" step="1" value={row.carPriceVnd}
                          onChange={(e) => updateRow(rowIndex, { carPriceVnd: e.target.value })} />
                      </Field>
                    </>
                  )}
                  <Button
                    onClick={() => setTypeRows((rows) => rows.filter((_, i) => i !== rowIndex))}
                    htmlType='button'
                    size='small'
                    danger>
                    {t.pages.feeBatches.removeFeeType}
                  </Button>
                </div>
                {feeType?.calculationType === 'COLLECTION_ON_BEHALF' && (
                  <div>
                    {row.onBehalfAmounts.map((amount, amountIndex) => (
                      <div key={amountIndex} style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                        gap: 12,
                        alignItems: 'end'
                      }}>
                        <Field label={t.common.household}>
                          <AppSelect
                            value={amount.householdId || undefined}
                            placeholder={t.pages.feeBatches.selectHousehold}
                            onChange={(e) => updateOnBehalf(rowIndex, amountIndex, { householdId: Number(e.target.value) })}
                            required
                          >
                            {households.map((h) => (
                              <option key={h.id} value={h.id}>
                                {h.householdCode}{h.apartmentNumber ? ` (${h.apartmentNumber})` : ''}
                              </option>
                            ))}
                          </AppSelect>
                        </Field>
                        <Field label={t.pages.feeBatches.amountVnd}>
                          <Input type="number" min="0" step="1" value={amount.amountVnd}
                            onChange={(e) => updateOnBehalf(rowIndex, amountIndex, { amountVnd: e.target.value })} required />
                        </Field>
                        <Button
                          onClick={() => setTypeRows((rows) => rows.map((r, i) => (i !== rowIndex ? r : {
                            ...r,
                            onBehalfAmounts: r.onBehalfAmounts.filter((_, j) => j !== amountIndex),
                          })))}
                          htmlType='button'
                          size='small'
                          danger>
                          {t.pages.feeBatches.removeHouseholdAmount}
                        </Button>
                      </div>
                    ))}
                    <Button
                      onClick={() => updateRow(rowIndex, {
                        onBehalfAmounts: [...row.onBehalfAmounts, { householdId: 0, amountVnd: '' }],
                      })} htmlType='button'
                      size='small'
                    >
                      {t.pages.feeBatches.addHouseholdAmount}
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
          <div style={{
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            marginBottom: 12,
            flexWrap: 'wrap'
          }}>
            <Button
              onClick={() => setTypeRows((rows) => [...rows, emptyTypeRow])}
              htmlType='button'>
              {t.pages.feeBatches.addFeeType}
            </Button>
          </div>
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
          <Field label={t.common.status}>
            <AppSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">{t.pages.feeBatches.allStatuses}</option>
              <option value="DRAFT">{t.pages.feeBatches.statusDraft}</option>
              <option value="ISSUED">{t.pages.feeBatches.statusIssued}</option>
              <option value="CLOSED">{t.pages.feeBatches.statusClosed}</option>
              <option value="DRAFT_CANCELLED">{t.pages.feeBatches.statusDraftCancelled}</option>
            </AppSelect>
          </Field>
        </div>
      </Card>
      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          columns={[
            { key: 'name', label: t.common.name },
            { key: 'period', label: t.pages.feeBatches.period, render: (r) => r.period ?? '' },
            { key: 'dueDate', label: t.pages.feeBatches.dueDate, render: (r) => r.dueDate ?? '' },
            { key: 'status', label: t.common.status, render: (r) => batchStatusLabel(r.status) },
            {
              key: 'totalAmount', label: t.pages.feeBatches.total,
              render: (r) => (r.totalsAvailable ? vnd(r.totalAmount ?? 0) : t.pages.feeBatches.notIssuedYet),
            },
            {
              key: 'replacesBatchName', label: t.pages.feeBatches.replacement,
              render: (r) => (r.replacesBatchName
                ? t.pages.feeBatches.replaces.replace('{name}', r.replacesBatchName)
                : r.replacedByBatchName ? t.pages.feeBatches.replacedBy.replace('{name}', r.replacedByBatchName) : ''),
            },
          ]}
          rows={batches}
          extraActions={(row) => {
            const menuItems: MenuProps['items'] = [];
            if (row.status === 'DRAFT') {
              menuItems.push(
                { key: 'preview', label: t.pages.feeBatches.preview },
                { key: 'issue', label: t.pages.feeBatches.issue },
                { key: 'cancel-draft', label: t.pages.feeBatches.cancelDraft, danger: true },
              );
            }
            if (row.status === 'ISSUED' || row.status === 'CLOSED') {
              menuItems.push({ key: 'replace', label: t.pages.feeBatches.replace });
            }
            return (
              <>
                {row.status === 'DRAFT' && (
                  <Button onClick={() => startEdit(row)} htmlType='button' size='small' type='primary'>{t.common.edit}</Button>
                )}
                {row.status === 'ISSUED' && (
                  <Button
                    onClick={() => setPendingConfirm({ kind: 'close', id: row.id, name: row.name ?? '' })}
                    htmlType='button'
                    size='small'
                    type='primary'>{t.pages.feeBatches.close}</Button>
                )}
                {row.status === 'CLOSED' && (
                  <Button onClick={() => void runAction(feeBatchService.replace, row.id, t.pages.feeBatches.replaced)} htmlType='button' size='small' type='primary'>{t.pages.feeBatches.replace}</Button>
                )}
                {menuItems.length > 0 && (
                  <Dropdown
                    menu={{
                      items: menuItems,
                      onClick: ({ key }) => {
                        if (key === 'preview') void loadPreview(row.id);
                        else if (key === 'issue') setPendingConfirm({ kind: 'issue', id: row.id, name: row.name ?? '' });
                        else if (key === 'cancel-draft') setPendingConfirm({ kind: 'cancelDraft', id: row.id, name: row.name ?? '' });
                        else if (key === 'replace') void runAction(feeBatchService.replace, row.id, t.pages.feeBatches.replaced);
                      },
                    }}
                    trigger={['click']}
                  >
                    <Button size='small' htmlType='button'>
                      {t.common.moreActions} <DownOutlined />
                    </Button>
                  </Dropdown>
                )}
              </>
            );
          }}
        />
      </Card>

      {preview && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>{t.pages.feeBatches.issuePreview}</Typography.Title>
          <p>
            {t.pages.feeBatches.total}: {vnd(preview.totalAmountVnd)} · {t.pages.feeBatches.householdsCount}: {preview.householdCount}
          </p>
          {preview.conflicts.length > 0 && (
            <Alert
              type='error'
              showIcon
              style={{
                marginBottom: 14
              }}
              title={preview.conflicts.map((conflict) => <p key={conflict}>{conflict}</p>)}></Alert>
          )}
          <Tabs
            items={[
              {
                key: 'items', label: t.pages.feeBatches.feeItemsToGenerate,
                children: (
          <ResourceTable
            columns={[
              { key: 'householdCode', label: t.common.household },
              { key: 'apartmentNumber', label: t.common.apartment },
              { key: 'feeTypeName', label: t.pages.feeBatches.feeType },
              { key: 'amountVnd', label: t.common.amount, render: (r) => vnd(r.amountVnd) },
              { key: 'basis', label: t.pages.feeBatches.basis },
            ]}
            rows={preview.rows}
          />
                ),
              },
              {
                key: 'skipped', label: t.pages.feeBatches.skipped,
                children: (
          <ResourceTable
            columns={[
              { key: 'householdCode', label: t.common.household },
              { key: 'apartmentNumber', label: t.common.apartment },
              { key: 'feeTypeName', label: t.pages.feeBatches.feeType },
              { key: 'reason', label: t.pages.feeBatches.reason },
            ]}
            rows={preview.skipped}
          />
                ),
              },
            ]}
          />
          <Button
            onClick={() => setPendingConfirm({ kind: 'issue', id: preview.feeBatchId, name: '' })} htmlType='button'
            type='primary'
          >
            {t.pages.feeBatches.issueThisBatch}
          </Button>
        </Card>
      )}

      <Modal
        open={pendingConfirm !== null}
        title={pendingConfirm?.kind === 'issue' ? t.pages.feeBatches.issueTitle : pendingConfirm?.kind === 'close' ? t.pages.feeBatches.closeTitle : t.pages.feeBatches.cancelDraftTitle}
        onOk={() => void runConfirmed()}
        onCancel={() => setPendingConfirm(null)}
        okText={pendingConfirm?.kind === 'issue' ? t.pages.feeBatches.confirmIssue : pendingConfirm?.kind === 'close' ? t.pages.feeBatches.confirmClose : t.pages.feeBatches.confirmCancellation}
        okType={pendingConfirm?.kind === 'cancelDraft' ? 'danger' : 'primary'}
        cancelText={t.common.cancel}
        destroyOnHidden
      >
        <Typography.Text>
          {pendingConfirm?.name ? `${pendingConfirm.name} — ` : ''}
          {pendingConfirm?.kind === 'issue' && t.pages.feeBatches.issueBody}
          {pendingConfirm?.kind === 'close' && t.pages.feeBatches.closeBody}
          {pendingConfirm?.kind === 'cancelDraft' && t.pages.feeBatches.cancelBody}
        </Typography.Text>
      </Modal>
    </div>
  );
}
