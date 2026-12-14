import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { vehicleFeeService, vehicleService } from '../services/vehicle.service';
import { errorMessage } from '../services/api';
import type { Vehicle, VehicleFee } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import { Alert, Button, Card, Input, Typography } from 'antd';

export default function VehicleFeePage() {
  const [items, setItems] = useState<VehicleFee[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ vehicleId: 0, monthYear: '', ticketType: 'MONTHLY', day: '' });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [queryForm, setQueryForm] = useState({ vehicleId: 0, monthYear: '' });

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [fees, vehicleList] = await Promise.all([
        vehicleFeeService.listAll(),
        vehicleService.listAll(),
      ]);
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

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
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
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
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
      <Typography.Title
        level={1}
        style={{
          marginTop: 0,
          marginBottom: 16
        }}>Vehicle Fees</Typography.Title>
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
          }}>{editingId === null ? 'Create fee' : 'Edit fee'}</Typography.Title>
        <form onSubmit={onSubmit} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Vehicle">
            <AppSelect value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: Number(e.target.value) })} required>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.licensePlate}</option>)}
            </AppSelect>
          </Field>
          <Field label="Month (yyyy-MM)">
            <Input placeholder="2026-12" value={form.monthYear} onChange={(e) => setForm({ ...form, monthYear: e.target.value })} />
          </Field>
          <Field label="Ticket type">
            <AppSelect value={form.ticketType} onChange={(e) => setForm({ ...form, ticketType: e.target.value })}>
              <option value="MONTHLY">MONTHLY</option>
              <option value="DAILY">DAILY</option>
            </AppSelect>
          </Field>
          <Field label="Day (for daily)">
            <Input type="date" value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })} />
          </Field>
          <Button htmlType='submit' type='primary'>{editingId === null ? 'Create fee' : 'Save changes'}</Button>
          {editingId !== null && (
            <Button onClick={() => setEditingId(null)} htmlType='button'>Cancel</Button>
          )}
        </form>
      </Card>
      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Query vehicle">
            <AppSelect value={queryForm.vehicleId} onChange={(e) => setQueryForm({ ...queryForm, vehicleId: Number(e.target.value) })}>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.licensePlate}</option>)}
            </AppSelect>
          </Field>
          <Field label="Query month (yyyy-MM)">
            <Input placeholder="2026-12" value={queryForm.monthYear} onChange={(e) => setQueryForm({ ...queryForm, monthYear: e.target.value })} />
          </Field>
          <Button onClick={() => void onQueryByVehicle()} htmlType='button' type='primary'>Search by vehicle</Button>
          <Button onClick={() => void reload()} htmlType='button'>Show all</Button>
        </div>
        <ResourceTable
          columns={[
            { key: 'vehicleId', label: 'Vehicle ID' },
            { key: 'monthYear', label: 'Month' },
            { key: 'ticketType', label: 'Ticket' },
            { key: 'amount', label: 'Amount' },
            { key: 'validFrom', label: 'Valid from' },
            { key: 'validTo', label: 'Valid to' },
            { key: 'isPaid', label: 'Paid', render: (r) => (r.isPaid ? 'Yes' : 'No') },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setForm({
              vehicleId: row.vehicleId, monthYear: row.monthYear ?? '',
              ticketType: row.ticketType ?? 'MONTHLY', day: row.day ?? '',
            });
          }}
          onDelete={async (row) => {
            try {
              await vehicleFeeService.remove(row.id);
              await reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
          extraActions={(row) => (
            <>
              {!row.isPaid && (
                <Button
                  onClick={() => vehicleFeeService.markPaid(row.id).then(reload).catch((err) => setError(errorMessage(err)))}
                  htmlType='button'
                  size='small'
                  type='primary'>
                  Mark paid
                </Button>
              )}
              {row.ticketType === 'MONTHLY' && (
                <Button
                  onClick={() => vehicleFeeService.renew(row.id).then(reload).catch((err) => setError(errorMessage(err)))} htmlType='button'
                  size='small'
                >
                  Renew
                </Button>
              )}
            </>
          )}
        />
      </Card>
    </div>
  );
}
