import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { utilityBillService, type UtilityBillRequest } from '../services/utilityBill.service';
import { householdService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Household, UtilityBill } from '../types/domain';
import { UTILITY_TYPES } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import { Alert, Button, Card, Input, Typography } from 'antd';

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
      const [bills, households] = await Promise.all([
        utilityBillService.listAll(),
        householdService.listAll(),
      ]);
      setItems(bills);
      setHouseholds(households);
      setForm((current) => (current.householdId === 0 && households[0]
        ? { ...current, householdId: households[0].id }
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
      <Typography.Title
        level={1}
        style={{
          marginTop: 0,
          marginBottom: 16
        }}>Utility Bills</Typography.Title>
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        message={error}></Alert>}
      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>{editingId === null ? 'Create bill' : 'Edit bill'}</Typography.Title>
        <form onSubmit={onSubmit} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Household">
            <AppSelect value={form.householdId} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </AppSelect>
          </Field>
          <Field label="Month (yyyy-MM)">
            <Input placeholder="2026-12" value={form.monthYear} onChange={(e) => setForm({ ...form, monthYear: e.target.value })} required />
          </Field>
          <Field label="Type">
            <AppSelect value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as UtilityBillRequest['type'] })}>
              {UTILITY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </AppSelect>
          </Field>
          <Field label="Amount">
            <Input type="number" step="0.01" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} required />
          </Field>
          <Button htmlType='submit' type='primary'>{editingId === null ? 'Create' : 'Save changes'}</Button>
        </form>
      </Card>
      <Card style={{
        marginBottom: 18
      }}>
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
            <Button
              onClick={() => utilityBillService.markPaid(row.id).then(reload).catch((err) => setError(errorMessage(err)))}
              htmlType='button'
              size='small'
              type='primary'>
              Mark paid
            </Button>
          ) : null}
        />
      </Card>
    </div>
  );
}
