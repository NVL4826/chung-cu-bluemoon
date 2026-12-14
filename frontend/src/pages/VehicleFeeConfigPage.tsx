import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { vehicleFeeConfigService, type VehicleFeeConfigRequest } from '../services/vehicle.service';
import { errorMessage } from '../services/api';
import type { VehicleFeeConfig } from '../types/domain';
import { VEHICLE_TYPES } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import { Alert, Button, Card, Input, Typography } from 'antd';

export default function VehicleFeeConfigPage() {
  const [items, setItems] = useState<VehicleFeeConfig[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<VehicleFeeConfigRequest>({
    vehicleType: 'MOTORBIKE', ticketType: 'MONTHLY', price: 0,
  });

  const reload = useCallback(async () => {
    setError(null);
    try {
      setItems(await vehicleFeeConfigService.listAll());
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
        await vehicleFeeConfigService.create({ ...form, price: Number(form.price) });
      } else {
        await vehicleFeeConfigService.update(editingId, { ...form, price: Number(form.price) });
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
        }}>Vehicle Fee Configs</Typography.Title>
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
          }}>{editingId === null ? 'Create config' : 'Edit config'}</Typography.Title>
        <form onSubmit={onSubmit} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Vehicle type">
            <AppSelect value={form.vehicleType} onChange={(e) => setForm({ ...form, vehicleType: e.target.value as VehicleFeeConfigRequest['vehicleType'] })}>
              {VEHICLE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </AppSelect>
          </Field>
          <Field label="Ticket type">
            <AppSelect value={form.ticketType} onChange={(e) => setForm({ ...form, ticketType: e.target.value as VehicleFeeConfigRequest['ticketType'] })}>
              <option value="MONTHLY">MONTHLY</option>
              <option value="DAILY">DAILY</option>
            </AppSelect>
          </Field>
          <Field label="Price">
            <Input type="number" step="0.01" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} required />
          </Field>
          <Button htmlType='submit' type='primary'>{editingId === null ? 'Create' : 'Save changes'}</Button>
        </form>
      </Card>
      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          columns={[
            { key: 'vehicleType', label: 'Vehicle type' },
            { key: 'ticketType', label: 'Ticket type' },
            { key: 'price', label: 'Price' },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setForm({ vehicleType: row.vehicleType, ticketType: row.ticketType, price: row.price });
          }}
          onDelete={async (row) => {
            try {
              await vehicleFeeConfigService.remove(row.id);
              await reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
        />
      </Card>
    </div>
  );
}
