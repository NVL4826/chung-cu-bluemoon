import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { useAuth } from '../context/AuthContext';
import { formatDateDmy, formatPeriod } from '../i18n/labels';
import { Alert, Button, Card, Drawer, Flex, Form, Input, Modal, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

const money = (value: number | null | undefined) => `${Number(value ?? 0).toLocaleString('vi-VN')} ₫`;

export default function UtilityBillPage() {
  const { t, locale } = useLocale();
  const UB = t.pages.utilityBills;
  const { isAdmin, roles } = useAuth();
  const residentMode = !isAdmin && roles.includes('USER');
  const utilityTypeLabel = (v: string): string =>
    (v === 'ELECTRICITY' ? UB.typeElectricity : v === 'WATER' ? UB.typeWater : v === 'INTERNET' ? UB.typeInternet : `${t.common.unknown} (${v})`);
  const [items, setItems] = useState<UtilityBill[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingRow, setEditingRow] = useState<UtilityBill | null>(null);
  const [form, setForm] = useState<UtilityBillRequest>({ householdId: 0, monthYear: '', type: 'ELECTRICITY', amount: 0 });
  const [amountError, setAmountError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [filters, setFilters] = useState({ householdId: '', monthYear: '', type: '', paidStatus: '' });
  const [appliedFilters, setAppliedFilters] = useState<typeof filters>({ householdId: '', monthYear: '', type: '', paidStatus: '' });
  const [markPaidTarget, setMarkPaidTarget] = useState<UtilityBill | null>(null);
  const [cancelPaidTarget, setCancelPaidTarget] = useState<UtilityBill | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const reload = useCallback(async () => {
    setError(null);
    try {
      if (residentMode) {
        const bills = await utilityBillService.listAll();
        setItems(Array.isArray(bills) ? bills : []);
        setHouseholds([]);
        return;
      }
      const [bills, householdsAll] = await Promise.all([
        utilityBillService.listAll(),
        householdService.listAll(),
      ]);
      setItems(Array.isArray(bills) ? bills : []);
      setHouseholds(Array.isArray(householdsAll) ? householdsAll : []);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [residentMode]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const householdLabel = useCallback((bill: UtilityBill): string => {
    const fromList = households.find((h) => h.id === bill.householdId);
    const code = bill.householdCode ?? fromList?.householdCode ?? `#${bill.householdId}`;
    const apartment = bill.apartmentNumber ?? fromList?.apartmentNumber ?? '';
    return apartment ? `${code} · ${apartment}` : code;
  }, [households]);

  const visibleItems = useMemo(() => items.filter((bill) => {
    if (appliedFilters.householdId && bill.householdId !== Number(appliedFilters.householdId)) return false;
    if (appliedFilters.monthYear && bill.monthYear !== appliedFilters.monthYear) return false;
    if (appliedFilters.type && bill.type !== appliedFilters.type) return false;
    if (appliedFilters.paidStatus === 'paid' && !bill.isPaid) return false;
    if (appliedFilters.paidStatus === 'unpaid' && bill.isPaid) return false;
    return true;
  }), [items, appliedFilters]);

  const filtersDirty = filters.householdId !== '' || filters.monthYear !== '' || filters.type !== '' || filters.paidStatus !== '';

  function parseAmount(raw: number): number | null {
    if (!Number.isInteger(raw) || raw <= 0) {
      setAmountError(UB.amountInvalid);
      return null;
    }
    setAmountError(null);
    return raw;
  }

  async function save() {
    setError(null);
    setSuccess(null);
    const amount = parseAmount(Number(form.amount));
    if (amount === null) return;
    if (!form.householdId || !form.monthYear) {
      setError(t.pages.residents.enterField.replace('{field}', form.householdId ? UB.monthLabel : t.common.household));
      return;
    }
    setBusy(true);
    try {
      let saved: UtilityBill;
      if (editingId === null) {
        saved = await utilityBillService.create({ ...form, amount });
        setSuccess(UB.createdSuccess
          .replace('{type}', utilityTypeLabel(saved.type))
          .replace('{month}', formatPeriod(saved.monthYear))
          .replace('{household}', householdLabel(saved)));
      } else {
        saved = await utilityBillService.update(editingId, {
          householdId: editingRow?.householdId ?? form.householdId,
          monthYear: editingRow?.monthYear ?? form.monthYear,
          type: editingRow?.type ?? form.type,
          amount,
        });
        setSuccess(UB.createdSuccess
          .replace('{type}', utilityTypeLabel(saved.type))
          .replace('{month}', formatPeriod(saved.monthYear))
          .replace('{household}', householdLabel(saved)));
      }
      setEditingId(null);
      setEditingRow(null);
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function openCreate() {
    setEditingId(null);
    setEditingRow(null);
    setAmountError(null);
    setForm({ householdId: 0, monthYear: '', type: 'ELECTRICITY', amount: 0 });
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setEditingRow(null);
    setFormOpen(false);
  }

  async function confirmMarkPaid() {
    if (!markPaidTarget) return;
    setBusy(true);
    setError(null);
    try {
      await utilityBillService.markPaid(markPaidTarget.id);
      setSuccess(UB.paidSuccess
        .replace('{type}', utilityTypeLabel(markPaidTarget.type))
        .replace('{month}', formatPeriod(markPaidTarget.monthYear)));
      setMarkPaidTarget(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function confirmCancelPaid() {
    if (!cancelPaidTarget || !cancelReason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await utilityBillService.unmarkPaid(cancelPaidTarget.id, cancelReason.trim());
      setSuccess(UB.cancelPaidSuccess);
      setCancelPaidTarget(null);
      setCancelReason('');
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const editing = editingId !== null;

  return (
    <div>
      <PageHeader
        title={t.menu.utilityBills}
        extra={residentMode ? undefined : (
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {UB.newBill}
          </Button>
        )}
      />
      {error && !formOpen && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}

      <Card style={{ marginBottom: 18 }}>
        <Flex gap={10} align="flex-end" wrap="wrap">
          {!residentMode && (
            <div style={{ minWidth: 200 }}>
              <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{UB.filterHousehold}</Typography.Text>
              <AppSelect aria-label={UB.filterHousehold} placeholder={UB.filterHousehold} value={filters.householdId || undefined} onChange={(e) => setFilters({ ...filters, householdId: e.target.value })}>
                {households.map((h) => (
                  <option key={h.id} value={h.id}>
                    {[h.householdCode, h.apartmentNumber ?? '', h.headName ?? h.ownerName ?? ''].filter(Boolean).join(' · ')}
                  </option>
                ))}
              </AppSelect>
            </div>
          )}
          <div style={{ minWidth: 150 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{UB.filterPeriod}</Typography.Text>
            <AppDatePicker picker="month" aria-label={UB.filterPeriod} placeholder="2026-12" value={filters.monthYear} onChange={(e) => setFilters({ ...filters, monthYear: e.target.value })} />
          </div>
          <div style={{ minWidth: 150 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{UB.filterType}</Typography.Text>
            <AppSelect aria-label={UB.filterType} value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })}>
              <option value="">{t.common.all}</option>
              {UTILITY_TYPES.map((ut) => <option key={ut} value={ut}>{utilityTypeLabel(ut)}</option>)}
            </AppSelect>
          </div>
          <div style={{ minWidth: 160 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{UB.filterPaid}</Typography.Text>
            <AppSelect aria-label={UB.filterPaid} value={filters.paidStatus} onChange={(e) => setFilters({ ...filters, paidStatus: e.target.value })}>
              <option value="">{UB.paidAll}</option>
              <option value="paid">{UB.paidYes}</option>
              <option value="unpaid">{UB.paidNo}</option>
            </AppSelect>
          </div>
          <Button onClick={() => setAppliedFilters(filters)} htmlType="button" type="primary">{t.common.search}</Button>
          <Button
            disabled={!filtersDirty}
            onClick={() => {
              const cleared = { householdId: '', monthYear: '', type: '', paidStatus: '' };
              setFilters(cleared);
              setAppliedFilters(cleared);
            }}
            htmlType="button"
          >
            {t.common.clear}
          </Button>
        </Flex>
        <ResourceTable
          columns={[
            { key: 'householdId', label: UB.householdId, render: (r) => householdLabel(r) },
            { key: 'monthYear', label: t.common.month, render: (r) => `${t.common.month} ${formatPeriod(r.monthYear)}` },
            { key: 'type', label: t.common.type, render: (r) => utilityTypeLabel(r.type) },
            { key: 'amount', label: t.common.amount, render: (r) => money(r.amount) },
            { key: 'isPaid', label: UB.paid, render: (r) => (r.isPaid ? UB.paidWord : UB.unpaidWord) },
            { key: 'paidDate', label: UB.paidDate, render: (r) => formatDateDmy(r.paidDate, locale) || '—' },
          ]}
          rows={visibleItems}
          extraActions={residentMode ? undefined : (row) => (
            <>
              {!row.isPaid && (
                <>
                  <Button onClick={() => setMarkPaidTarget(row)} htmlType="button" size="small" type="primary">
                    {UB.markPaid}
                  </Button>
                  <Button
                    onClick={() => {
                      setEditingId(row.id);
                      setEditingRow(row);
                      setAmountError(null);
                      setForm({ householdId: row.householdId, monthYear: row.monthYear, type: row.type, amount: row.amount });
                      setFormOpen(true);
                    }}
                    htmlType="button"
                    size="small"
                  >
                    {t.common.edit}
                  </Button>
                </>
              )}
              {row.isPaid && (
                <Button
                  onClick={() => { setCancelPaidTarget(row); setCancelReason(''); }}
                  htmlType="button"
                  size="small"
                  danger
                  type="text"
                >
                  {UB.cancelPaidBtn}
                </Button>
              )}
            </>
          )}
        />
      </Card>

      <Drawer
        title={editing ? UB.editTitle : UB.createTitle}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType="button">{t.common.cancel}</Button>
            <Button type="primary" loading={busy} disabled={busy} onClick={() => void save()}>{editing ? t.common.saveChanges : t.common.create}</Button>
          </Flex>
        }
      >
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        <Form layout="vertical" onFinish={() => void save()} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Field label={t.common.household}>
            <AppSelect
              value={form.householdId || undefined}
              placeholder={t.common.household}
              disabled={editing}
              onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })}
              required
            >
              {households.map((h) => (
                <option key={h.id} value={h.id}>
                  {[h.householdCode, h.apartmentNumber ?? '', h.headName ?? h.ownerName ?? ''].filter(Boolean).join(' · ')}
                </option>
              ))}
            </AppSelect>
          </Field>
          <Field label={UB.monthLabel}>
            <AppDatePicker picker="month" placeholder="2026-12" value={form.monthYear} disabled={editing} onChange={(e) => setForm({ ...form, monthYear: e.target.value })} required />
          </Field>
          <Field label={t.common.type}>
            <AppSelect value={form.type} disabled={editing} onChange={(e) => setForm({ ...form, type: e.target.value as UtilityBillRequest['type'] })}>
              {UTILITY_TYPES.map((ut) => <option key={ut} value={ut}>{utilityTypeLabel(ut)}</option>)}
            </AppSelect>
          </Field>
          <Field label={t.common.amount} error={amountError ?? undefined}>
            <Input
              type="number" step="1" min="1" value={form.amount}
              onChange={(e) => { setForm({ ...form, amount: Number(e.target.value) }); setAmountError(null); }}
              required
            />
          </Field>
        </Form>
      </Drawer>

      <Modal
        open={markPaidTarget !== null}
        title={UB.markPaidConfirmTitle}
        onCancel={() => setMarkPaidTarget(null)}
        footer={null}
        destroyOnHidden
      >
        {markPaidTarget && (
          <>
            <Typography.Text style={{ display: 'block', marginBottom: 16 }}>
              {UB.markPaidConfirmBody
                .replace('{amount}', money(markPaidTarget.amount))
                .replace('{household}', householdLabel(markPaidTarget))
                .replace('{type}', utilityTypeLabel(markPaidTarget.type))
                .replace('{month}', formatPeriod(markPaidTarget.monthYear))}
            </Typography.Text>
            <Flex gap={8}>
              <Button type="primary" loading={busy} disabled={busy} onClick={() => void confirmMarkPaid()}>{UB.markPaid}</Button>
              <Button onClick={() => setMarkPaidTarget(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </>
        )}
      </Modal>

      <Modal
        open={cancelPaidTarget !== null}
        title={UB.cancelPaidTitle}
        onCancel={() => setCancelPaidTarget(null)}
        footer={null}
        destroyOnHidden
      >
        {cancelPaidTarget && (
          <>
            <Typography.Text style={{ display: 'block', marginBottom: 12 }}>
              {UB.cancelPaidBody
                .replace('{household}', householdLabel(cancelPaidTarget))
                .replace('{type}', utilityTypeLabel(cancelPaidTarget.type))
                .replace('{month}', formatPeriod(cancelPaidTarget.monthYear))}
            </Typography.Text>
            <Field label={UB.cancelReason}>
              <Input maxLength={500} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} required />
            </Field>
            <Flex gap={8} style={{ marginTop: 12 }}>
              <Button danger type="primary" disabled={!cancelReason.trim() || busy} loading={busy} onClick={() => void confirmCancelPaid()}>
                {UB.confirmCancelPaid}
              </Button>
              <Button onClick={() => setCancelPaidTarget(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </>
        )}
      </Modal>
    </div>
  );
}
