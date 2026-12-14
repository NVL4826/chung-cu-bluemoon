import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { feeCollectionService, feeTypeService, type FeeTypeRequest } from '../services/fee.service';
import { householdService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { FeeCalculationType, FeeCollection, FeeType, Household } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

export default function FeeManagementPage() {
  const [feeTypes, setFeeTypes] = useState<FeeType[]>([]);
  const [collections, setCollections] = useState<FeeCollection[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingTypeId, setEditingTypeId] = useState<number | null>(null);
  const emptyTypeForm: FeeTypeRequest = { name: '', description: '', calculationType: 'PER_AREA' };
  const [typeForm, setTypeForm] = useState<FeeTypeRequest>(emptyTypeForm);
  const [collectionForm, setCollectionForm] = useState({
    householdId: 0, feeTypeId: 0, yearMonth: '', amount: 0,
  });
  const [statsMonth, setStatsMonth] = useState('');
  const [stats, setStats] = useState<Record<string, number> | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [types, page, householdPage] = await Promise.all([
        feeTypeService.list(0, 100),
        feeCollectionService.list(0, 50),
        householdService.list(0, 200),
      ]);
      setFeeTypes(types.content);
      setCollections(page.content);
      setHouseholds(householdPage.content);
      setCollectionForm((current) => ({
        ...current,
        householdId: current.householdId || householdPage.content[0]?.id || 0,
        feeTypeId: current.feeTypeId || types.content[0]?.id || 0,
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function submitType(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      if (editingTypeId === null) {
        await feeTypeService.create(typeForm);
      } else {
        await feeTypeService.update(editingTypeId, typeForm);
      }
      setEditingTypeId(null);
      setTypeForm(emptyTypeForm);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function submitCollection(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await feeCollectionService.create({
        householdId: Number(collectionForm.householdId),
        feeTypeId: Number(collectionForm.feeTypeId),
        yearMonth: collectionForm.yearMonth,
        amount: Number(collectionForm.amount),
      });
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="page-title">Fees</h1>
      {error && <div className="error-box">{error}</div>}

      <div className="panel">
        <h2>Fee types</h2>
        <form className="form-grid" onSubmit={submitType}>
          <Field label="Name">
            <input value={typeForm.name} maxLength={100} onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })} required />
          </Field>
          <Field label="Description (optional)">
            <input value={typeForm.description ?? ''} maxLength={500} onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })} />
          </Field>
          <Field label="Expected calculation">
            <select
              value={typeForm.calculationType}
              onChange={(e) => setTypeForm({ ...typeForm, calculationType: e.target.value as FeeCalculationType })}
              required
            >
              <option value="PER_AREA">By apartment area</option>
              <option value="PER_VEHICLE">Fixed per vehicle</option>
              <option value="COLLECTION_ON_BEHALF">Collected on behalf, per household</option>
            </select>
          </Field>
          <button className="btn" type="submit">{editingTypeId === null ? 'Create fee type' : 'Save changes'}</button>
        </form>
        <ResourceTable
          columns={[
            { key: 'name', label: 'Name' },
            { key: 'description', label: 'Description', render: (r) => r.description ?? '' },
            { key: 'calculationType', label: 'Expected calculation' },
            { key: 'active', label: 'Applying', render: (r) => (r.active ? 'Yes' : 'No') },
          ]}
          rows={feeTypes}
          onEdit={(row) => {
            setEditingTypeId(row.id);
            setTypeForm({ name: row.name, description: row.description ?? '', calculationType: row.calculationType });
          }}
          onDelete={async (row) => {
            try {
              await feeTypeService.remove(row.id);
              await reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
        />
      </div>

      <div className="panel">
        <h2>Create collection</h2>
        <form className="form-grid" onSubmit={submitCollection}>
          <Field label="Household">
            <select value={collectionForm.householdId} onChange={(e) => setCollectionForm({ ...collectionForm, householdId: Number(e.target.value) })} required>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </select>
          </Field>
          <Field label="Fee type">
            <select value={collectionForm.feeTypeId} onChange={(e) => setCollectionForm({ ...collectionForm, feeTypeId: Number(e.target.value) })} required>
              {feeTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <Field label="Month (yyyy-MM)">
            <input placeholder="2026-12" value={collectionForm.yearMonth} onChange={(e) => setCollectionForm({ ...collectionForm, yearMonth: e.target.value })} required />
          </Field>
          <Field label="Amount">
            <input type="number" step="0.01" min="0" value={collectionForm.amount} onChange={(e) => setCollectionForm({ ...collectionForm, amount: Number(e.target.value) })} required />
          </Field>
          <button className="btn" type="submit">Create collection</button>
        </form>
        <div className="toolbar" style={{ marginTop: 16 }}>
          <input placeholder="yyyy-MM" value={statsMonth} onChange={(e) => setStatsMonth(e.target.value)} />
          <button className="btn secondary" type="button" onClick={() => {
            if (!statsMonth) return;
            feeCollectionService.statistics(statsMonth).then(setStats).catch((err) => setError(errorMessage(err)));
          }}>
            Show statistics
          </button>
        </div>
        {stats && (
          <p>
            Expected: {stats.expectedAmount} · Collected: {stats.collectedAmount} · Remaining:{' '}
            {stats.remainingAmount} · Rate: {stats.collectionRate}%
          </p>
        )}
        <ResourceTable
          columns={[
            { key: 'householdCode', label: 'Household' },
            { key: 'feeTypeName', label: 'Fee type' },
            { key: 'yearMonth', label: 'Month' },
            { key: 'amount', label: 'Amount' },
            { key: 'isPaid', label: 'Paid', render: (r) => (r.isPaid ? 'Yes' : 'No') },
          ]}
          rows={collections}
          onDelete={async (row) => {
            try {
              await feeCollectionService.remove(row.id);
              await reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
          extraActions={(row) => !row.isPaid ? (
            <button
              type="button" className="btn small"
              onClick={() => {
                feeCollectionService.markPaid(row.id, 'current-user').then(reload).catch((err) => setError(errorMessage(err)));
              }}
            >
              Mark paid
            </button>
          ) : null}
        />
      </div>
    </div>
  );
}
