import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { feeBatchService, type CreateFeeBatchRequest, type FeeBatchTypeRequest } from '../services/feeBatch.service';
import { feeTypeService } from '../services/fee.service';
import { householdService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { FeeBatch, FeeBatchPreview, FeeType, Household } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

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
      <h1 className="page-title">Fee Batches</h1>
      {error && <div className="error-box">{error}</div>}
      {success && <div className="success-box">{success}</div>}

      <div className="panel">
        <h2>{editingId === null ? 'New fee batch draft' : 'Edit fee batch draft'}</h2>
        <form onSubmit={onSubmit}>
          <div className="form-grid">
            <Field label="Name">
              <input value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Description">
              <input value={form.description} maxLength={500} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
            <Field label="Period">
              <input type="month" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} required />
            </Field>
            <Field label="Due date">
              <input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </Field>
          </div>

          <h3>Fee types</h3>
          {typeRows.map((row, rowIndex) => {
            const feeType = feeTypes.find((t) => t.id === row.feeTypeId);
            const options = feeTypes.filter(
              (t) => t.id === row.feeTypeId || !typeRows.some((r, i) => i !== rowIndex && r.feeTypeId === t.id),
            );
            return (
              <div key={rowIndex} className="panel">
                <div className="form-grid">
                  <Field label="Fee type">
                    <select
                      value={row.feeTypeId}
                      onChange={(e) => updateRow(rowIndex, { feeTypeId: Number(e.target.value) })}
                      required
                    >
                      <option value={0}>Select fee type</option>
                      {options.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}{t.active ? '' : ' (stopped)'}</option>
                      ))}
                    </select>
                  </Field>
                  {feeType?.calculationType === 'PER_AREA' && (
                    <Field label="Unit price (VND)">
                      <input type="number" min="0" step="1" value={row.unitPriceVnd}
                        onChange={(e) => updateRow(rowIndex, { unitPriceVnd: e.target.value })} />
                    </Field>
                  )}
                  {feeType?.calculationType === 'PER_VEHICLE' && (
                    <>
                      <Field label="Motorbike price (VND)">
                        <input type="number" min="0" step="1" value={row.motorbikePriceVnd}
                          onChange={(e) => updateRow(rowIndex, { motorbikePriceVnd: e.target.value })} />
                      </Field>
                      <Field label="Car price (VND)">
                        <input type="number" min="0" step="1" value={row.carPriceVnd}
                          onChange={(e) => updateRow(rowIndex, { carPriceVnd: e.target.value })} />
                      </Field>
                    </>
                  )}
                  <button
                    type="button" className="btn small danger"
                    onClick={() => setTypeRows((rows) => rows.filter((_, i) => i !== rowIndex))}
                  >
                    Remove fee type
                  </button>
                </div>
                {feeType?.calculationType === 'COLLECTION_ON_BEHALF' && (
                  <div>
                    {row.onBehalfAmounts.map((amount, amountIndex) => (
                      <div key={amountIndex} className="form-grid">
                        <Field label="Household">
                          <select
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
                          </select>
                        </Field>
                        <Field label="Amount (VND)">
                          <input type="number" min="0" step="1" value={amount.amountVnd}
                            onChange={(e) => updateOnBehalf(rowIndex, amountIndex, { amountVnd: e.target.value })} required />
                        </Field>
                        <button
                          type="button" className="btn small danger"
                          onClick={() => setTypeRows((rows) => rows.map((r, i) => (i !== rowIndex ? r : {
                            ...r,
                            onBehalfAmounts: r.onBehalfAmounts.filter((_, j) => j !== amountIndex),
                          })))}
                        >
                          Remove household amount
                        </button>
                      </div>
                    ))}
                    <button
                      type="button" className="btn small secondary"
                      onClick={() => updateRow(rowIndex, {
                        onBehalfAmounts: [...row.onBehalfAmounts, { householdId: 0, amountVnd: '' }],
                      })}
                    >
                      Add household amount
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          <div className="toolbar">
            <button
              type="button" className="btn secondary"
              onClick={() => setTypeRows((rows) => [...rows, emptyTypeRow])}
            >
              Add fee type
            </button>
            <button className="btn" type="submit">
              {editingId === null ? 'Create fee batch' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>

      <div className="panel">
        <div className="toolbar">
          <Field label="Status">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="ISSUED">Issued</option>
              <option value="CLOSED">Closed</option>
              <option value="DRAFT_CANCELLED">Draft cancelled</option>
            </select>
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
                  <button type="button" className="btn small" onClick={() => startEdit(row)}>Edit</button>
                  <button type="button" className="btn small secondary" onClick={() => void loadPreview(row.id)}>Preview</button>
                  <button type="button" className="btn small" onClick={() => void runAction(feeBatchService.issue, row.id, 'Fee batch issued.')}>Issue</button>
                  <button type="button" className="btn small danger" onClick={() => void runAction(feeBatchService.cancelDraft, row.id, 'Fee batch draft cancelled.')}>Cancel draft</button>
                </>
              )}
              {row.status === 'ISSUED' && (
                <>
                  <button type="button" className="btn small" onClick={() => void runAction(feeBatchService.close, row.id, 'Fee batch closed.')}>Close</button>
                  <button type="button" className="btn small secondary" onClick={() => void runAction(feeBatchService.replace, row.id, 'Replacement draft created.')}>Replace</button>
                </>
              )}
              {row.status === 'CLOSED' && (
                <button type="button" className="btn small secondary" onClick={() => void runAction(feeBatchService.replace, row.id, 'Replacement draft created.')}>Replace</button>
              )}
            </>
          )}
        />
      </div>

      {preview && (
        <div className="panel">
          <h2>Issue preview</h2>
          <p>
            Total: {vnd(preview.totalAmountVnd)} · Households: {preview.householdCount}
          </p>
          {preview.conflicts.length > 0 && (
            <div className="error-box">
              {preview.conflicts.map((conflict) => <p key={conflict}>{conflict}</p>)}
            </div>
          )}
          <h3>Fee items to generate</h3>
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
          <h3>Skipped</h3>
          <ResourceTable
            columns={[
              { key: 'householdCode', label: 'Household' },
              { key: 'apartmentNumber', label: 'Apartment' },
              { key: 'feeTypeName', label: 'Fee type' },
              { key: 'reason', label: 'Reason' },
            ]}
            rows={preview.skipped}
          />
          <button
            type="button" className="btn"
            onClick={() => void runAction(feeBatchService.issue, preview.feeBatchId, 'Fee batch issued.')}
          >
            Issue this batch
          </button>
        </div>
      )}
    </div>
  );
}
