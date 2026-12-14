import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { feeBatchService, type CreateFeeBatchRequest, type FeeBatchTypeRequest } from '../services/feeBatch.service';
import { feeTypeService } from '../services/fee.service';
import { householdService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { FeeBatch, FeeBatchPreview, FeeType, Household } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import { Alert, Button, Card, Input, Typography } from 'antd';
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

export default function FeeBatchPage() {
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

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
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
        setSuccess('Fee batch draft created.');
      } else {
        await feeBatchService.updateDraft(editingId, payload);
        setSuccess('Fee batch draft updated.');
      }
      setEditingId(null);
      setEditingVersion(undefined);
      setForm({ name: '', description: '', period: '', dueDate: '' });
      setTypeRows([emptyTypeRow]);
      setPreview(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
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
      <Typography.Title
        level={1}
        style={{
          marginTop: 0,
          marginBottom: 16
        }}>Fee Batches</Typography.Title>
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
          }}>{editingId === null ? 'New fee batch draft' : 'Edit fee batch draft'}</Typography.Title>
        <form onSubmit={onSubmit}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label="Name">
              <Input value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Description">
              <Input value={form.description} maxLength={500} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
            <Field label="Period">
              <Input type="month" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} required />
            </Field>
            <Field label="Due date">
              <Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </Field>
          </div>

          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>Fee types</Typography.Title>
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
                  <Field label="Fee type">
                    <AppSelect
                      value={row.feeTypeId}
                      onChange={(e) => updateRow(rowIndex, { feeTypeId: Number(e.target.value) })}
                      required
                    >
                      <option value={0}>Select fee type</option>
                      {options.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}{t.active ? '' : ' (stopped)'}</option>
                      ))}
                    </AppSelect>
                  </Field>
                  {feeType?.calculationType === 'PER_AREA' && (
                    <Field label="Unit price (VND)">
                      <Input type="number" min="0" step="1" value={row.unitPriceVnd}
                        onChange={(e) => updateRow(rowIndex, { unitPriceVnd: e.target.value })} />
                    </Field>
                  )}
                  {feeType?.calculationType === 'PER_VEHICLE' && (
                    <>
                      <Field label="Motorbike price (VND)">
                        <Input type="number" min="0" step="1" value={row.motorbikePriceVnd}
                          onChange={(e) => updateRow(rowIndex, { motorbikePriceVnd: e.target.value })} />
                      </Field>
                      <Field label="Car price (VND)">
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
                    Remove fee type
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
                        <Field label="Household">
                          <AppSelect
                            value={amount.householdId}
                            onChange={(e) => updateOnBehalf(rowIndex, amountIndex, { householdId: Number(e.target.value) })}
                            required
                          >
                            <option value={0}>Select household</option>
                            {households.map((h) => (
                              <option key={h.id} value={h.id}>
                                {h.householdCode}{h.apartmentNumber ? ` (${h.apartmentNumber})` : ''}
                              </option>
                            ))}
                          </AppSelect>
                        </Field>
                        <Field label="Amount (VND)">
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
                          Remove household amount
                        </Button>
                      </div>
                    ))}
                    <Button
                      onClick={() => updateRow(rowIndex, {
                        onBehalfAmounts: [...row.onBehalfAmounts, { householdId: 0, amountVnd: '' }],
                      })} htmlType='button'
                      size='small'
                    >
                      Add household amount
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
              Add fee type
            </Button>
            <Button htmlType='submit' type='primary'>
              {editingId === null ? 'Create fee batch' : 'Save changes'}
            </Button>
          </div>
        </form>
      </Card>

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
          <Field label="Status">
            <AppSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="ISSUED">Issued</option>
              <option value="CLOSED">Closed</option>
              <option value="DRAFT_CANCELLED">Draft cancelled</option>
            </AppSelect>
          </Field>
        </div>
        <ResourceTable
          columns={[
            { key: 'name', label: 'Name' },
            { key: 'period', label: 'Period', render: (r) => r.period ?? '' },
            { key: 'dueDate', label: 'Due date', render: (r) => r.dueDate ?? '' },
            { key: 'status', label: 'Status' },
            {
              key: 'totalAmount', label: 'Total',
              render: (r) => (r.totalsAvailable ? vnd(r.totalAmount ?? 0) : 'Not issued yet'),
            },
            {
              key: 'replacesBatchName', label: 'Replacement',
              render: (r) => (r.replacesBatchName
                ? `Replaces ${r.replacesBatchName}`
                : r.replacedByBatchName ? `Replaced by ${r.replacedByBatchName}` : ''),
            },
          ]}
          rows={batches}
          extraActions={(row) => (
            <>
              {row.status === 'DRAFT' && (
                <>
                  <Button
                    onClick={() => startEdit(row)}
                    htmlType='button'
                    size='small'
                    type='primary'>Edit</Button>
                  <Button onClick={() => void loadPreview(row.id)} htmlType='button' size='small'>Preview</Button>
                  <Button
                    onClick={() => void runAction(feeBatchService.issue, row.id, 'Fee batch issued.')}
                    htmlType='button'
                    size='small'
                    type='primary'>Issue</Button>
                  <Button
                    onClick={() => void runAction(feeBatchService.cancelDraft, row.id, 'Fee batch draft cancelled.')}
                    htmlType='button'
                    size='small'
                    danger>Cancel draft</Button>
                </>
              )}
              {row.status === 'ISSUED' && (
                <>
                  <Button
                    onClick={() => void runAction(feeBatchService.close, row.id, 'Fee batch closed.')}
                    htmlType='button'
                    size='small'
                    type='primary'>Close</Button>
                  <Button onClick={() => void runAction(feeBatchService.replace, row.id, 'Replacement draft created.')} htmlType='button' size='small'>Replace</Button>
                </>
              )}
              {row.status === 'CLOSED' && (
                <Button onClick={() => void runAction(feeBatchService.replace, row.id, 'Replacement draft created.')} htmlType='button' size='small'>Replace</Button>
              )}
            </>
          )}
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
            }}>Issue preview</Typography.Title>
          <p>
            Total: {vnd(preview.totalAmountVnd)} · Households: {preview.householdCount}
          </p>
          {preview.conflicts.length > 0 && (
            <Alert
              type='error'
              showIcon
              style={{
                marginBottom: 14
              }}
              message={preview.conflicts.map((conflict) => <p key={conflict}>{conflict}</p>)}></Alert>
          )}
          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>Fee items to generate</Typography.Title>
          <ResourceTable
            columns={[
              { key: 'householdCode', label: 'Household' },
              { key: 'apartmentNumber', label: 'Apartment' },
              { key: 'feeTypeName', label: 'Fee type' },
              { key: 'amountVnd', label: 'Amount', render: (r) => vnd(r.amountVnd) },
              { key: 'basis', label: 'Basis' },
            ]}
            rows={preview.rows}
          />
          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>Skipped</Typography.Title>
          <ResourceTable
            columns={[
              { key: 'householdCode', label: 'Household' },
              { key: 'apartmentNumber', label: 'Apartment' },
              { key: 'feeTypeName', label: 'Fee type' },
              { key: 'reason', label: 'Reason' },
            ]}
            rows={preview.skipped}
          />
          <Button
            onClick={() => void runAction(feeBatchService.issue, preview.feeBatchId, 'Fee batch issued.')} htmlType='button'
            type='primary'
          >
            Issue this batch
          </Button>
        </Card>
      )}
    </div>
  );
}
