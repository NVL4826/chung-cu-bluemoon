import { useCallback, useEffect, useState } from 'react';
import { vehicleFeeService, vehicleService } from '../services/vehicle.service';
import { errorMessage } from '../services/api';
import type { Vehicle, VehicleFee } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { useAuth } from '../context/AuthContext';
import { Alert, Button, Card, Divider, Drawer, Flex, Form } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

export default function VehicleFeePage() {
  const { t } = useLocale();
  const ticketTypeLabel = (v: string): string =>
    (v === 'MONTHLY' ? t.pages.vehicleFees.monthly : v === 'DAILY' ? t.pages.vehicleFees.daily : v);
  const { isAdmin, roles } = useAuth();
  // Cư dân: chỉ xem phí xe của hộ mình (backend thu hẹp theo hộ); tạo/sửa/ghi nhận/gia hạn là thao tác BQT.
  const residentMode = !isAdmin && roles.includes('USER');
  const [items, setItems] = useState<VehicleFee[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ vehicleId: 0, monthYear: '', ticketType: 'MONTHLY', day: '' });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [queryForm, setQueryForm] = useState({ vehicleId: 0, monthYear: '' });
  const [formOpen, setFormOpen] = useState(false);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [fees, vehicleList] = residentMode
        ? await Promise.all([vehicleFeeService.listAll(), vehicleService.searchMine()])
        : await Promise.all([vehicleFeeService.listAll(), vehicleService.listAll()]);
      setItems(fees);
      setVehicles(vehicleList);
      setForm((current) => (current.vehicleId === 0 && vehicleList[0]
        ? { ...current, vehicleId: vehicleList[0].id }
        : current));
      setQueryForm((current) => (current.vehicleId === 0 && vehicleList[0]
        ? { ...current, vehicleId: vehicleList[0].id }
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
      const payload = {
        vehicleId: Number(form.vehicleId),
        monthYear: form.monthYear || undefined,
        ticketType: form.ticketType,
        day: form.day || undefined,
      };
      if (editingId === null) {
        await vehicleFeeService.create(payload);
      } else {
        await vehicleFeeService.update(editingId, payload);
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
    setForm((current) => ({ vehicleId: current.vehicleId, monthYear: '', ticketType: 'MONTHLY', day: '' }));
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setFormOpen(false);
  }

  async function onQueryByVehicle() {
    setError(null);
    try {
      const vehicleId = Number(queryForm.vehicleId);
      const result = queryForm.monthYear.trim()
        ? await vehicleFeeService.listByVehicleAndMonth(vehicleId, queryForm.monthYear.trim(), 0, 20)
        : await vehicleFeeService.listByVehicle(vehicleId, 0, 20);
      setItems(result.content);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <PageHeader
        title={t.menu.vehicleFees}
        extra={residentMode ? undefined : (
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {t.pages.vehicleFees.newFee}
          </Button>
        )}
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
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label={t.pages.vehicleFees.queryVehicle}>
            <AppSelect value={queryForm.vehicleId || undefined} placeholder={t.pages.vehicleFees.selectVehicle} onChange={(e) => setQueryForm({ ...queryForm, vehicleId: Number(e.target.value) })}>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.licensePlate}</option>)}
            </AppSelect>
          </Field>
          <Field label={t.pages.vehicleFees.queryMonth}>
            <AppDatePicker picker="month" placeholder="2026-12" value={queryForm.monthYear} onChange={(e) => setQueryForm({ ...queryForm, monthYear: e.target.value })} />
          </Field>
          <Button onClick={() => void onQueryByVehicle()} htmlType='button' type='primary'>{t.pages.vehicleFees.searchByVehicle}</Button>
          <Button onClick={() => void reload()} htmlType='button'>{t.pages.vehicleFees.showAll}</Button>
        </div>
      </Card>
      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          columns={[
            { key: 'vehicleId', label: t.pages.vehicleFees.vehicleId, render: (r) => vehicles.find((v) => v.id === r.vehicleId)?.licensePlate ?? String(r.vehicleId) },
            { key: 'monthYear', label: t.common.month },
            { key: 'ticketType', label: t.pages.vehicleFees.ticket, render: (r) => ticketTypeLabel(r.ticketType ?? '') },
            { key: 'amount', label: t.common.amount },
            { key: 'validFrom', label: t.pages.vehicleFees.validFrom },
            { key: 'validTo', label: t.pages.vehicleFees.validTo },
            { key: 'isPaid', label: t.pages.utilityBills.paid, render: (r) => (r.isPaid ? t.common.yes : t.common.no) },
          ]}
          rows={items}
          onEdit={residentMode ? undefined : (row) => {
            setEditingId(row.id);
            setForm({
              vehicleId: row.vehicleId, monthYear: row.monthYear ?? '',
              ticketType: row.ticketType ?? 'MONTHLY', day: row.day ?? '',
            });
            setFormOpen(true);
          }}
          onDelete={residentMode ? undefined : async (row) => {
            try {
              await vehicleFeeService.remove(row.id);
              await reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
          extraActions={residentMode ? undefined : (row) => (
            <>
              {!row.isPaid && (
                <Button
                  onClick={() => vehicleFeeService.markPaid(row.id).then(reload).catch((err) => setError(errorMessage(err)))}
                  htmlType='button'
                  size='small'
                  type='primary'>
                  {t.pages.vehicleFees.markPaid}
                </Button>
              )}
              {row.ticketType === 'MONTHLY' && (
                <Button
                  onClick={() => vehicleFeeService.renew(row.id).then(reload).catch((err) => setError(errorMessage(err)))} htmlType='button'
                  size='small'
                >
                  {t.pages.vehicleFees.renew}
                </Button>
              )}
            </>
          )}
        />
      </Card>

      <Drawer
        title={editingId === null ? t.pages.vehicleFees.createTitle : t.pages.vehicleFees.editTitle}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType='button'>{t.common.cancel}</Button>
            <Button type='primary' onClick={() => void save()}>{editingId === null ? t.pages.vehicleFees.createTitle : t.common.saveChanges}</Button>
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
          <Divider>{t.pages.vehicleFees.divider}</Divider>
          <Field label={t.pages.vehicleFees.vehicle}>
            <AppSelect value={form.vehicleId || undefined} placeholder={t.pages.vehicleFees.selectVehicle} onChange={(e) => setForm({ ...form, vehicleId: Number(e.target.value) })} required>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.licensePlate}</option>)}
            </AppSelect>
          </Field>
          <Field label={t.pages.vehicleFees.monthLabel}>
            <AppDatePicker picker="month" placeholder="2026-12" value={form.monthYear} onChange={(e) => setForm({ ...form, monthYear: e.target.value })} />
          </Field>
          <Field label={t.pages.vehicleFees.ticketType}>
            <AppSelect value={form.ticketType} onChange={(e) => setForm({ ...form, ticketType: e.target.value })}>
              <option value="MONTHLY">{t.pages.vehicleFees.monthly}</option>
              <option value="DAILY">{t.pages.vehicleFees.daily}</option>
            </AppSelect>
          </Field>
          <Field label={t.pages.vehicleFees.dayForDaily}>
            <AppDatePicker value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })} />
          </Field>
        </Form>
      </Drawer>
    </div>
  );
}
