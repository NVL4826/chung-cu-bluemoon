import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { utilityBillService, type UtilityBillRequest } from '../services/utilityBill.service';
import { householdService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Household, UtilityBill } from '../types/domain';
import { UTILITY_TYPES } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

export default function UtilityBillPage() {
  const [items, setItems] = useState<UtilityBill[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<UtilityBillRequest>({
    householdId: 0, monthYear: '', type: 'ELECTRICITY', amount: 0,
  });

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [bills, householdPage] = await Promise.all([
        utilityBillService.list(0, 100),
        householdService.list(0, 200),
      ]);
      setItems(bills.content);
      setHouseholds(householdPage.content);
      setForm((current) => (current.householdId === 0 && householdPage.content[0]
        ? { ...current, householdId: householdPage.content[0].id }
        : current));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      if (editingId === null) {
        await utilityBillService.create({ ...form, amount: Number(form.amount) });
      } else {
        await utilityBillService.update(editingId, { ...form, amount: Number(form.amount) });
      }
      setEditingId(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="page-title">Utility Bills</h1>
      {error && <div className="error-box">{error}</div>}
      <div className="panel">
        <h2>{editingId === null ? 'Create bill' : 'Edit bill'}</h2>
        <form className="form-grid" onSubmit={onSubmit}>
          <Field label="Household">
            <select value={form.householdId} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </select>
          </Field>
          <Field label="Month (yyyy-MM)">
            <input placeholder="2026-12" value={form.monthYear} onChange={(e) => setForm({ ...form, monthYear: e.target.value })} required />
          </Field>
          <Field label="Type">
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as UtilityBillRequest['type'] })}>
              {UTILITY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Amount">
            <input type="number" step="0.01" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} required />
          </Field>
          <button className="btn" type="submit">{editingId === null ? 'Create' : 'Save changes'}</button>
        </form>
      </div>
      <div className="panel">
        <ResourceTable
          columns={[
            { key: 'householdId', label: 'Household ID' },
            { key: 'monthYear', label: 'Month' },
            { key: 'type', label: 'Type' },
            { key: 'amount', label: 'Amount' },
            { key: 'isPaid', label: 'Paid', render: (r) => (r.isPaid ? 'Yes' : 'No') },
            { key: 'paidDate', label: 'Paid date' },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setForm({ householdId: row.householdId, monthYear: row.monthYear, type: row.type, amount: row.amount });
          }}
          onDelete={async (row) => {
            try {
              await utilityBillService.remove(row.id);
              await reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
          extraActions={(row) => !row.isPaid ? (
            <button
              type="button" className="btn small"
              onClick={() => utilityBillService.markPaid(row.id).then(reload).catch((err) => setError(errorMessage(err)))}
            >
              Mark paid
            </button>
          ) : null}
        />
      </div>
    </div>
  );
}
