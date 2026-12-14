import { useCallback, useEffect, useState } from 'react';
import { utilityBillService, type UtilityBillRequest } from '../services/utilityBill.service';
import { householdService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Household, UtilityBill } from '../types/domain';
import { UTILITY_TYPES } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Drawer, Flex, Form, Input } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

const EMPTY_FORM: UtilityBillRequest = {
  householdId: 0, monthYear: '', type: 'ELECTRICITY', amount: 0,
};

export default function UtilityBillPage() {
  const { t } = useLocale();
  const utilityTypeLabel = (v: string): string =>
    (v === 'ELECTRICITY' ? t.pages.utilityBills.typeElectricity : v === 'WATER' ? t.pages.utilityBills.typeWater : v === 'INTERNET' ? t.pages.utilityBills.typeInternet : v);
  const [items, setItems] = useState<UtilityBill[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<UtilityBillRequest>(EMPTY_FORM);
  const [formOpen, setFormOpen] = useState(false);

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

  async function save() {
    setError(null);
    try {
      if (editingId === null) {
        await utilityBillService.create({ ...form, amount: Number(form.amount) });
      } else {
        await utilityBillService.update(editingId, { ...form, amount: Number(form.amount) });
      }
      setEditingId(null);
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function openCreate() {
    setEditingId(null);
    setForm((current) => ({ ...EMPTY_FORM, householdId: current.householdId }));
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setFormOpen(false);
  }

  return (
    <div>
      <PageHeader
        title={t.menu.utilityBills}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {t.pages.utilityBills.newBill}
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
      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          columns={[
            { key: 'householdId', label: t.pages.utilityBills.householdId },
            { key: 'monthYear', label: t.common.month },
            { key: 'type', label: t.common.type, render: (r) => utilityTypeLabel(r.type) },
            { key: 'amount', label: t.common.amount },
            { key: 'isPaid', label: t.pages.utilityBills.paid, render: (r) => (r.isPaid ? t.common.yes : t.common.no) },
            { key: 'paidDate', label: t.pages.utilityBills.paidDate },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setForm({ householdId: row.householdId, monthYear: row.monthYear, type: row.type, amount: row.amount });
            setFormOpen(true);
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
              {t.pages.utilityBills.markPaid}
            </Button>
          ) : null}
        />
      </Card>

      <Drawer
        title={editingId === null ? t.pages.utilityBills.createTitle : t.pages.utilityBills.editTitle}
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
        <Form layout="vertical" onFinish={() => void save()} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Field label={t.common.household}>
            <AppSelect value={form.householdId} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </AppSelect>
          </Field>
          <Field label={t.pages.utilityBills.monthLabel}>
            <AppDatePicker picker="month" placeholder="2026-12" value={form.monthYear} onChange={(e) => setForm({ ...form, monthYear: e.target.value })} required />
          </Field>
          <Field label={t.common.type}>
            <AppSelect value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as UtilityBillRequest['type'] })}>
              {UTILITY_TYPES.map((ut) => <option key={ut} value={ut}>{utilityTypeLabel(ut)}</option>)}
            </AppSelect>
          </Field>
          <Field label={t.common.amount}>
            <Input type="number" step="0.01" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} required />
          </Field>
        </Form>
      </Drawer>
    </div>
  );
}
