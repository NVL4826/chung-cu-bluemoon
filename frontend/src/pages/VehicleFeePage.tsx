import { useCallback, useEffect, useMemo, useState } from 'react';
import { vehicleFeeConfigService, vehicleFeeService, vehicleService } from '../services/vehicle.service';
import { errorMessage } from '../services/api';
import type { Vehicle, VehicleFee, VehicleFeeConfig } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { useAuth } from '../context/AuthContext';
import { formatDateDmy, formatPeriod } from '../i18n/labels';
import { Alert, Button, Card, Descriptions, Drawer, Flex, Form, Input, Modal, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

const money = (value: number | null | undefined) => `${Number(value ?? 0).toLocaleString('vi-VN')} ₫`;

export default function VehicleFeePage() {
  const { t, locale } = useLocale();
  const VF = t.pages.vehicleFees;
  const ticketTypeLabel = (v: string): string =>
    (v === 'MONTHLY' ? VF.monthly : v === 'DAILY' ? VF.daily : `${t.common.unknown} (${v})`);
  const { isAdmin, roles } = useAuth();
  // Cư dân: chỉ xem phí xe của hộ mình (backend thu hẹp theo hộ); tạo/sửa/ghi nhận/gia hạn là thao tác BQT.
  const residentMode = !isAdmin && roles.includes('USER');
  const [items, setItems] = useState<VehicleFee[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [configs, setConfigs] = useState<VehicleFeeConfig[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState({ vehicleId: 0, monthYear: '', ticketType: 'MONTHLY', day: '' });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingRow, setEditingRow] = useState<VehicleFee | null>(null);
  const [monthError, setMonthError] = useState<string | null>(null);
  const [dayError, setDayError] = useState<string | null>(null);
  const [filters, setFilters] = useState({ vehicleId: '', monthYear: '', ticketType: '', paidStatus: '' });
  const [appliedFilters, setAppliedFilters] = useState<typeof filters>({ vehicleId: '', monthYear: '', ticketType: '', paidStatus: '' });
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [markPaidTarget, setMarkPaidTarget] = useState<VehicleFee | null>(null);
  const [cancelPaidTarget, setCancelPaidTarget] = useState<VehicleFee | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [renewTarget, setRenewTarget] = useState<VehicleFee | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [fees, vehicleList, configList] = residentMode
        ? await Promise.all([
          vehicleFeeService.listAll(),
          vehicleService.searchMine(),
          (async () => vehicleFeeConfigService.listAll())().catch(() => [] as VehicleFeeConfig[]),
        ])
        : await Promise.all([
          vehicleFeeService.listAll(),
          vehicleService.listAll(),
          (async () => vehicleFeeConfigService.listAll())().catch(() => [] as VehicleFeeConfig[]),
        ]);
      setItems(Array.isArray(fees) ? fees : []);
      setVehicles(Array.isArray(vehicleList) ? vehicleList : []);
      setConfigs(Array.isArray(configList) ? configList : []);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [residentMode]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const plateOf = useCallback((vehicleId: number): string =>
    vehicles.find((v) => v.id === vehicleId)?.licensePlate ?? `#${vehicleId}`, [vehicles]);

  const visibleItems = useMemo(() => items.filter((fee) => {
    if (appliedFilters.vehicleId && fee.vehicleId !== Number(appliedFilters.vehicleId)) return false;
    if (appliedFilters.monthYear && fee.monthYear !== appliedFilters.monthYear) return false;
    if (appliedFilters.ticketType && fee.ticketType !== appliedFilters.ticketType) return false;
    if (appliedFilters.paidStatus === 'paid' && !fee.isPaid) return false;
    if (appliedFilters.paidStatus === 'unpaid' && fee.isPaid) return false;
    return true;
  }), [items, appliedFilters]);

  const filtersDirty = filters.vehicleId !== '' || filters.monthYear !== '' || filters.ticketType !== '' || filters.paidStatus !== '';

  function clearFilters() {
    const cleared = { vehicleId: '', monthYear: '', ticketType: '', paidStatus: '' };
    setFilters(cleared);
    setAppliedFilters(cleared);
  }

  async function save() {
    setError(null);
    setSuccess(null);
    if (editingId === null) {
      if (form.ticketType === 'MONTHLY' && !form.monthYear) {
        setMonthError(VF.monthRequired);
        return;
      }
      if (form.ticketType === 'DAILY' && !form.day) {
        setDayError(VF.dayRequired);
        return;
      }
      if (!form.vehicleId) {
        setError(VF.selectVehicle);
        return;
      }
    } else if (form.ticketType === 'MONTHLY' && !form.monthYear) {
      setMonthError(VF.monthRequired);
      return;
    }
    setMonthError(null);
    setDayError(null);
    setBusy(true);
    try {
      let saved: VehicleFee;
      if (editingId === null) {
        if (form.ticketType === 'DAILY') {
          saved = await vehicleFeeService.createDayTicket({
            vehicleId: Number(form.vehicleId),
            ticketType: 'DAILY',
            day: form.day,
          });
        } else {
          saved = await vehicleFeeService.create({
            vehicleId: Number(form.vehicleId),
            monthYear: form.monthYear,
            ticketType: form.ticketType,
          });
        }
        setSuccess(VF.createdSuccess
          .replace('{plate}', plateOf(saved.vehicleId))
          .replace('{month}', formatPeriod(saved.monthYear ?? form.monthYear))
          .replace('{amount}', money(saved.amount)));
      } else {
        saved = await vehicleFeeService.update(editingId, {
          vehicleId: Number(form.vehicleId),
          monthYear: form.ticketType === 'MONTHLY' ? form.monthYear : undefined,
          ticketType: form.ticketType,
        });
        setSuccess(VF.createdSuccess
          .replace('{plate}', plateOf(saved.vehicleId))
          .replace('{month}', formatPeriod(saved.monthYear ?? form.monthYear))
          .replace('{amount}', money(saved.amount)));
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
    setMonthError(null);
    setDayError(null);
    setForm({ vehicleId: 0, monthYear: '', ticketType: 'MONTHLY', day: '' });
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
      await vehicleFeeService.markPaid(markPaidTarget.id);
      setSuccess(VF.paidSuccess
        .replace('{plate}', plateOf(markPaidTarget.vehicleId))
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
      await vehicleFeeService.unmarkPaid(cancelPaidTarget.id, cancelReason.trim());
      setSuccess(VF.cancelPaidSuccess);
      setCancelPaidTarget(null);
      setCancelReason('');
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function nextMonthOf(monthYear: string): string {
    const [y, m] = monthYear.split('-').map(Number);
    const next = new Date(y, m, 1);
    return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
  }

  const renewNextMonth = renewTarget?.monthYear ? nextMonthOf(renewTarget.monthYear) : '';
  const renewVehicle = renewTarget ? vehicles.find((v) => v.id === renewTarget.vehicleId) : undefined;
  const renewPrice = renewVehicle
    ? configs.find((c) => c.vehicleType === renewVehicle.type && c.ticketType === 'MONTHLY')?.price
    : undefined;
  const renewExists = renewTarget !== null && items.some(
    (f) => f.vehicleId === renewTarget.vehicleId && f.monthYear === renewNextMonth && f.ticketType === 'MONTHLY',
  );

  async function confirmRenew() {
    if (!renewTarget) return;
    setBusy(true);
    setError(null);
    try {
      const created = await vehicleFeeService.renew(renewTarget.id);
      setSuccess(VF.renewSuccess
        .replace('{plate}', plateOf(created.vehicleId))
        .replace('{month}', formatPeriod(created.monthYear)));
      setRenewTarget(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title={t.menu.vehicleFees}
        extra={residentMode ? undefined : (
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {VF.newFee}
          </Button>
        )}
      />
      {error && !formOpen && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}

      <Card style={{ marginBottom: 18 }}>
        <Flex gap={10} align="flex-end" wrap="wrap">
          <div style={{ minWidth: 180 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{VF.queryVehicle}</Typography.Text>
            <AppSelect aria-label={VF.queryVehicle} placeholder={VF.selectVehicle} value={filters.vehicleId || undefined} onChange={(e) => setFilters({ ...filters, vehicleId: e.target.value })}>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.licensePlate}</option>)}
            </AppSelect>
          </div>
          <div style={{ minWidth: 160 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{VF.queryMonth}</Typography.Text>
            <AppDatePicker picker="month" aria-label={VF.queryMonth} placeholder="2026-12" value={filters.monthYear} onChange={(e) => setFilters({ ...filters, monthYear: e.target.value })} />
          </div>
          <div style={{ minWidth: 150 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{VF.filterTicketType}</Typography.Text>
            <AppSelect aria-label={VF.filterTicketType} value={filters.ticketType} onChange={(e) => setFilters({ ...filters, ticketType: e.target.value })}>
              <option value="">{t.common.all}</option>
              <option value="MONTHLY">{VF.monthly}</option>
              <option value="DAILY">{VF.daily}</option>
            </AppSelect>
          </div>
          <div style={{ minWidth: 160 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{VF.filterPaidStatus}</Typography.Text>
            <AppSelect aria-label={VF.filterPaidStatus} value={filters.paidStatus} onChange={(e) => setFilters({ ...filters, paidStatus: e.target.value })}>
              <option value="">{t.common.all}</option>
              <option value="paid">{VF.paidWord}</option>
              <option value="unpaid">{VF.unpaidWord}</option>
            </AppSelect>
          </div>
          <Button onClick={() => setAppliedFilters(filters)} htmlType="button" type="primary">{VF.searchByVehicle}</Button>
          <Button disabled={!filtersDirty} onClick={clearFilters} htmlType="button">{t.common.clear}</Button>
        </Flex>
        <ResourceTable
          columns={[
            { key: 'vehicleId', label: VF.vehicleId, render: (r) => plateOf(r.vehicleId) },
            { key: 'monthYear', label: t.common.month, render: (r) => `${t.common.month} ${formatPeriod(r.monthYear)}` },
            { key: 'ticketType', label: VF.ticket, render: (r) => ticketTypeLabel(r.ticketType ?? '') },
            { key: 'amount', label: t.common.amount, render: (r) => money(r.amount) },
            {
              key: 'validity', label: VF.validity,
              render: (r) => (r.validFrom || r.validTo)
                ? `${formatDateDmy(r.validFrom, locale) || '—'} – ${formatDateDmy(r.validTo, locale) || '—'}`
                : '—',
            },
            { key: 'isPaid', label: t.pages.utilityBills.paid, render: (r) => (r.isPaid ? VF.paidWord : VF.unpaidWord) },
            { key: 'paidDate', label: VF.paidDateCol, render: (r) => formatDateDmy(r.paidDate, locale) || '—' },
          ]}
          rows={visibleItems}
          extraActions={residentMode ? undefined : (row) => (
            <>
              {!row.isPaid && (
                <Button onClick={() => setMarkPaidTarget(row)} htmlType="button" size="small" type="primary">
                  {VF.markPaid}
                </Button>
              )}
              {row.isPaid && (
                <Button
                  onClick={() => { setCancelPaidTarget(row); setCancelReason(''); }}
                  htmlType="button"
                  size="small"
                  danger
                  type="text"
                >
                  {VF.cancelPaidBtn}
                </Button>
              )}
              {row.ticketType === 'MONTHLY' && (
                <Button onClick={() => setRenewTarget(row)} htmlType="button" size="small">
                  {VF.renew}
                </Button>
              )}
              <Button
                onClick={() => {
                  setEditingId(row.id);
                  setEditingRow(row);
                  setMonthError(null);
                  setDayError(null);
                  setForm({
                    vehicleId: row.vehicleId, monthYear: row.monthYear ?? '',
                    ticketType: row.ticketType ?? 'MONTHLY', day: row.day ?? '',
                  });
                  setFormOpen(true);
                }}
                htmlType="button"
                size="small"
              >
                {t.common.edit}
              </Button>
            </>
          )}
        />
      </Card>

      <Drawer
        title={editingId === null ? VF.createTitle : VF.editTitle}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType="button">{t.common.cancel}</Button>
            <Button type="primary" loading={busy} disabled={busy} onClick={() => void save()}>{editingId === null ? VF.createTitle : t.common.saveChanges}</Button>
          </Flex>
        }
      >
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        <Form layout="vertical" onFinish={() => void save()} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Field label={VF.vehicle} help={editingId !== null ? VF.vehicledLockedHint : undefined}>
            <AppSelect
              value={form.vehicleId || undefined}
              placeholder={VF.selectVehicle}
              disabled={editingId !== null}
              onChange={(e) => setForm({ ...form, vehicleId: Number(e.target.value) })}
              required
            >
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.licensePlate}</option>)}
            </AppSelect>
          </Field>
          <Field label={VF.ticketType}>
            <AppSelect
              value={form.ticketType}
              disabled={editingId !== null}
              onChange={(e) => setForm({ ...form, ticketType: e.target.value })}
            >
              <option value="MONTHLY">{VF.monthly}</option>
              <option value="DAILY">{VF.daily}</option>
            </AppSelect>
          </Field>
          {form.ticketType === 'MONTHLY' && (
            <Field label={VF.monthLabel} error={monthError ?? undefined}>
              <AppDatePicker picker="month" placeholder="2026-12" value={form.monthYear} onChange={(e) => { setForm({ ...form, monthYear: e.target.value }); setMonthError(null); }} required />
            </Field>
          )}
          {form.ticketType === 'DAILY' && editingId === null && (
            <Field label={VF.dayForDaily} error={dayError ?? undefined}>
              <AppDatePicker value={form.day} onChange={(e) => { setForm({ ...form, day: e.target.value }); setDayError(null); }} required />
            </Field>
          )}
          {editingRow && (
            <Typography.Text type="secondary">
              {VF.ticketType}: {ticketTypeLabel(editingRow.ticketType ?? '')} · {t.common.amount}: {money(editingRow.amount)}
            </Typography.Text>
          )}
        </Form>
      </Drawer>

      <Modal
        open={markPaidTarget !== null}
        title={VF.markPaidConfirmTitle}
        onCancel={() => setMarkPaidTarget(null)}
        footer={null}
        destroyOnHidden
      >
        {markPaidTarget && (
          <>
            <Typography.Text style={{ display: 'block', marginBottom: 16 }}>
              {VF.markPaidConfirmBody
                .replace('{amount}', money(markPaidTarget.amount))
                .replace('{plate}', plateOf(markPaidTarget.vehicleId))
                .replace('{month}', formatPeriod(markPaidTarget.monthYear))}
            </Typography.Text>
            <Flex gap={8}>
              <Button type="primary" loading={busy} disabled={busy} onClick={() => void confirmMarkPaid()}>{VF.markPaid}</Button>
              <Button onClick={() => setMarkPaidTarget(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </>
        )}
      </Modal>

      <Modal
        open={cancelPaidTarget !== null}
        title={VF.cancelPaidTitle}
        onCancel={() => setCancelPaidTarget(null)}
        footer={null}
        destroyOnHidden
      >
        {cancelPaidTarget && (
          <>
            <Typography.Text style={{ display: 'block', marginBottom: 12 }}>
              {VF.cancelPaidBody
                .replace('{amount}', money(cancelPaidTarget.amount))
                .replace('{plate}', plateOf(cancelPaidTarget.vehicleId))
                .replace('{month}', formatPeriod(cancelPaidTarget.monthYear))}
            </Typography.Text>
            <Field label={VF.cancelReason}>
              <Input maxLength={500} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} required />
            </Field>
            <Flex gap={8} style={{ marginTop: 12 }}>
              <Button danger type="primary" disabled={!cancelReason.trim() || busy} loading={busy} onClick={() => void confirmCancelPaid()}>
                {VF.confirmCancelPaid}
              </Button>
              <Button onClick={() => setCancelPaidTarget(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </>
        )}
      </Modal>

      <Modal
        open={renewTarget !== null}
        title={VF.renewConfirmTitle}
        onCancel={() => setRenewTarget(null)}
        footer={null}
        destroyOnHidden
      >
        {renewTarget && (
          <>
            {renewExists ? (
              <Alert type="warning" showIcon title={VF.renewConfirmBody
                .replace('{plate}', plateOf(renewTarget.vehicleId))
                .replace('{month}', formatPeriod(renewNextMonth))
                .replace('{amount}', renewPrice != null ? money(renewPrice) : '—')} />
            ) : (
              <Descriptions bordered column={1} size="small" style={{ marginBottom: 16 }}>
                <Descriptions.Item label={VF.vehicle}>{plateOf(renewTarget.vehicleId)}</Descriptions.Item>
                <Descriptions.Item label={t.common.month}>{formatPeriod(renewNextMonth)}</Descriptions.Item>
                <Descriptions.Item label={t.common.amount}>{renewPrice != null ? money(renewPrice) : '—'}</Descriptions.Item>
              </Descriptions>
            )}
            <Flex gap={8}>
              <Button type="primary" disabled={renewExists || busy} loading={busy} onClick={() => void confirmRenew()}>{VF.renew}</Button>
              <Button onClick={() => setRenewTarget(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </>
        )}
      </Modal>
    </div>
  );
}
